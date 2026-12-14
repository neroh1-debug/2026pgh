// 자율형공립고 2.0 자체평가회 — 실시간 인터랙티브 발표 서버 (Node 내장 http + Server-Sent Events)
// 실행: node server.js   (환경변수 PORT, PUBLIC_URL, PIN 선택)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const QRCode = require('qrcode');
const CFG = require('./public/config.js');

const argPort = process.argv.slice(2).find((a) => /^\d+$/.test(a));
const PORT = Number(process.env.PORT || argPort) || 8080;
const PIN = process.env.PIN || '0821';
const PUBLIC_DIR = path.join(__dirname, 'public');
const STATE_FILE = path.join(__dirname, 'state.json');
const ROSTER_FILE = path.join(__dirname, 'roster.csv');
const ROSTER_LOCAL = path.join(__dirname, 'roster.local.csv');
const PLAN = CFG.PLAN;
const TOTAL_SLIDES = PLAN.length;
const NG = CFG.GROUPS.length;
// 화면 파일 버전: 내용이 바뀌면 값이 달라짐 → 열려 있던 화면이 새 버전으로 자동 새로고침
const BUILD = (() => {
  const h = crypto.createHash('sha1');
  for (const f of ['index.html', 'app.js', 'slides.js', 'config.js', 'styles.css', 'deco.js']) {
    try { h.update(fs.readFileSync(path.join(PUBLIC_DIR, f))); } catch (_) { /* 없음 */ }
  }
  return h.digest('hex').slice(0, 10);
})();

const INTERACTIONS = {};
PLAN.forEach((p, i) => { if (p.interact) INTERACTIONS[i + 1] = p.interact; });
const ANSWERS = {};
for (const [s, cfg] of Object.entries(INTERACTIONS)) if (cfg.quiz) ANSWERS[s] = CFG.QUIZ[cfg.quiz].answer;
const REPORT_SLIDES = new Set(PLAN.map((p, i) => (['shareAll', 'report'].includes(p.key) ? i + 1 : 0)).filter(Boolean));

// ---------- 상태 ----------
let state = {
  slide: 1,
  responses: {},   // { [slide]: { [clientId]: value } }
  questions: [],   // { id, text, name, ts, done }
  spotlight: null, // 화면에 띄운 질문/의견 id
  reveal: {},      // { [slide]: true }
  tokens: [],
  roster: [],      // { name, group, leader, note }
  people: {},      // { [clientId]: { name, group, ts } }
  leaders: {},     // { [group]: name }
  reports: {},     // { [group]: { review, propose, status, by, ts } }  분임장 최종 의견
  notes: {},       // { [group]: { [name]: { review, propose, ts } } }  분임원 개인 의견
  comments: {},    // { [group]: [{ id, t, name, ts, hidden }] }
  timers: {},      // { discuss: {dur,end,left}, note: {...} }
};
try { state = Object.assign(state, JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))); } catch (_) { /* 처음 실행 */ }
// 타이머 기본 시간(분): 분임 토의 30분, 개인 의견 입력 5분
const TIMER_DEFAULT = { discuss: 30, note: 5 };
state.timers = state.timers || {};
if (state.timer && !state.timers.discuss) state.timers.discuss = state.timer; // 예전 저장 형식 이어받기
delete state.timer;
for (const [k, m] of Object.entries(TIMER_DEFAULT)) if (!state.timers[k]) state.timers[k] = { dur: m * 60000, end: null, left: m * 60000 };

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = STATE_FILE + '.tmp';
    fs.writeFile(tmp, JSON.stringify(state), (e) => { if (!e) fs.rename(tmp, STATE_FILE, () => {}); });
  }, 300);
}
const tokens = new Set(state.tokens || []);

// ---------- 명단 ----------
const norm = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
const YES = /^(o|ㅇ|○|●|v|y|yes|1|예|분임장|장|true)$/i;

// 명단 형식 (기본은 ①)
//  ① 이름(분임번호):  홍길동(1), 김철수(1), *이영희(2) …  쉼표·띄어쓰기·줄바꿈 모두 구분자.  * = 분임장,  동명이인은 김민수(1, 수학)
//  ② 한 줄에 한 분임: 1: 이름, 이름, *분임장이름 …   (줄 대신 ; 로 구분해도 됨 — Render 환경변수용)
//  ③ 한 줄에 한 명:   이름, 분임, 분임장(O), 비고   (엑셀 붙여넣기)
const NAME_GROUP = /(\*?)\s*([^\s,;()、/*][^,;()、/*]*?)\s*\(\s*(\d+)\s*(?:[,/·]\s*([^)]*?))?\s*\)\s*(\*?)/g;
function parseRoster(text) {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n|;/)) {
    const line = raw.replace(/^﻿/, '').trim();
    if (!line || line.startsWith('#')) continue;
    if (/\(\s*\d+\s*(?:[,/·][^)]*)?\)/.test(line)) {
      for (const m of line.matchAll(NAME_GROUP)) {
        const group = Number(m[3]);
        const name = m[2].trim();
        if (!name || group < 1 || group > NG) continue;
        out.push({ name: name.slice(0, 20), group, leader: !!(m[1] || m[5]), note: (m[4] || '').trim().slice(0, 20) });
      }
      continue;
    }
    const gl = line.match(/^(\d+)\s*(?:분임)?\s*:\s*(.+)$/);
    if (gl) {
      const group = Number(gl[1]);
      if (group < 1 || group > NG) continue;
      for (let nm of gl[2].split(/[,、/]/)) {
        nm = nm.trim();
        if (!nm) continue;
        const leader = nm.startsWith('*');
        out.push({ name: nm.replace(/^\*/, '').trim().slice(0, 20), group, leader, note: '' });
      }
      continue;
    }
    const cols = line.split(/\t|,/).map((c) => c.trim());
    const name = cols[0];
    const gm = String(cols[1] || '').match(/\d+/);
    if (!name || !gm) continue; // 머리글 줄 등은 건너뜀
    const group = Number(gm[0]);
    if (group < 1 || group > NG) continue;
    out.push({ name: name.slice(0, 20), group, leader: YES.test(cols[2] || ''), note: (cols[3] || '').slice(0, 20) });
  }
  return out;
}
// 분임 관리 화면에 보여 줄 명단: 분임별 한 줄, 이름(분임번호)
function rosterText(roster = state.roster) {
  const lines = [];
  for (let g = 1; g <= NG; g++) {
    const list = roster.filter((r) => r.group === g)
      .map((r) => `${r.leader ? '*' : ''}${r.name}(${g}${r.note ? ', ' + r.note : ''})`);
    if (list.length) lines.push(list.join(', '));
  }
  return lines.join('\n');
}
function applyRosterLeaders() {
  for (const r of state.roster) if (r.leader) state.leaders[r.group] = r.name;
}
// 실제 명단은 공개 저장소에 올리지 않음: roster.local.csv(업로드 제외) → 환경변수 ROSTER → roster.csv(예시) 순서로 읽음
function loadRoster() {
  const sources = [
    () => fs.readFileSync(ROSTER_LOCAL, 'utf8'),
    () => process.env.ROSTER || '',
    () => fs.readFileSync(ROSTER_FILE, 'utf8'),
  ];
  for (const src of sources) {
    let list = [];
    try { list = parseRoster(src()); } catch (_) { /* 없음 */ }
    if (list.length) return list;
  }
  return [];
}
if (!state.roster.length) {
  state.roster = loadRoster();
  applyRosterLeaders();
}

// ---------- 집계 ----------
function aggregate(slide) {
  const cfg = INTERACTIONS[slide];
  const r = state.responses[slide] || {};
  const people = Object.keys(r).length;
  const answer = state.reveal[slide] && slide in ANSWERS ? ANSWERS[slide] : null;
  if (cfg.type === 'choice' || cfg.type === 'multi') {
    const counts = Array(cfg.options.length).fill(0);
    for (const v of Object.values(r)) for (const n of [].concat(v)) if (counts[n - 1] !== undefined) counts[n - 1]++;
    return { type: cfg.type, counts, total: people, answer };
  }
  if (cfg.type === 'like') return { type: 'like', total: people };
  if (cfg.type === 'text') {
    const list = [];
    for (const arr of Object.values(r)) for (const o of arr) if (!o.hidden) list.push({ id: o.id, t: o.t, ts: o.ts });
    list.sort((a, b) => b.ts - a.ts);
    return { type: 'text', list, total: people };
  }
  // words
  const groups = new Map();
  for (const arr of Object.values(r)) {
    for (const w of arr) {
      const k = norm(w.t);
      if (!k) continue;
      const g = groups.get(k) || { count: 0, first: w.ts, forms: {} };
      g.count++;
      g.forms[w.t] = (g.forms[w.t] || 0) + 1;
      g.first = Math.min(g.first, w.ts);
      groups.set(k, g);
    }
  }
  const words = [...groups.values()].map((g) => ({
    text: Object.entries(g.forms).sort((a, b) => b[1] - a[1])[0][0], count: g.count, first: g.first,
  }));
  words.sort((a, b) => b.count - a.count || a.first - b.first);
  return { type: 'words', words: words.slice(0, 80), total: people };
}

function groupsInfo() {
  const info = [];
  for (let g = 1; g <= NG; g++) {
    const joined = new Set();
    for (const p of Object.values(state.people)) if (p.group === g) joined.add(p.name);
    const rep = state.reports[g];
    info.push({
      g,
      roster: state.roster.filter((r) => r.group === g).length,
      joined: [...joined],
      leader: state.leaders[g] || null,
      status: rep ? rep.status : null,
      notes: Object.values(state.notes[g] || {}).filter((n) => CFG.FIELDS.some((f) => (n[f.key] || '').trim())).length,
    });
  }
  return info;
}

function publicState() {
  const results = {};
  if (INTERACTIONS[state.slide]) results[state.slide] = aggregate(state.slide);
  const spot = findSpot(state.spotlight);
  return {
    slide: state.slide,
    results,
    groups: groupsInfo(),
    timer: Object.assign({ now: Date.now() }, state.timers.discuss),
    timers: state.timers,
    openQuestions: state.questions.filter((q) => !q.done).length,
    spotlight: spot,
    clients: [...clients.values()].filter((c) => !c.presenter).length,
    joined: new Set(Object.values(state.people).map((p) => p.name)).size,
    rosterSize: state.roster.length,
    epoch: state.epoch || 0,
    build: BUILD,
  };
}
function findSpot(id) {
  if (!id) return null;
  if (id.startsWith('o:')) {
    const oid = id.slice(2);
    for (const bucket of Object.values(state.responses)) {
      for (const v of Object.values(bucket)) {
        if (!Array.isArray(v)) continue;
        const o = v.find((x) => x && x.id === oid);
        if (o) return { id, text: o.t, kind: 'opinion' };
      }
    }
    return null;
  }
  const q = state.questions.find((x) => x.id === id);
  return q ? { id, text: q.text, name: q.name, kind: 'question' } : null;
}

// ---------- SSE ----------
const clients = new Map(); // res -> { presenter, cid }
let broadcastTimer = null;
function broadcast() {
  if (broadcastTimer) return;
  broadcastTimer = setTimeout(() => {
    broadcastTimer = null;
    const pub = `event: state\ndata: ${JSON.stringify(publicState())}\n\n`;
    // 분임장 최종 의견·댓글·분임원 개인 의견 (개인 의견은 같은 분임과 발표자에게만)
    const allComments = {};
    for (let g = 1; g <= NG; g++) allComments[g] = (state.comments[g] || []).filter((c) => !c.hidden).map(({ id, t, name, ts }) => ({ id, t, name, ts }));
    const pack = (o) => `event: reports\ndata: ${JSON.stringify(o)}\n\n`;
    const presFull = pack({ reports: state.reports, comments: allComments, notes: state.notes });
    const perGroup = {}, fullFor = {};
    for (let g = 1; g <= NG; g++) {
      const own = { [g]: state.notes[g] || {} };
      perGroup[g] = pack({ reports: state.reports[g] ? { [g]: state.reports[g] } : {}, comments: { [g]: allComments[g] }, notes: own });
      fullFor[g] = pack({ reports: state.reports, comments: allComments, notes: own });
    }
    const fullAnon = pack({ reports: state.reports, comments: allComments, notes: {} });
    const pres = `event: questions\ndata: ${JSON.stringify({ questions: state.questions })}\n\n`;
    const needAll = REPORT_SLIDES.has(state.slide);
    for (const [res, info] of clients) {
      res.write(pub);
      const me = info.cid && state.people[info.cid];
      if (info.presenter) res.write(presFull);
      else if (needAll) res.write(me ? fullFor[me.group] : fullAnon);
      else if (me) res.write(perGroup[me.group]);
      if (info.presenter) res.write(pres);
    }
  }, 150);
}
setInterval(() => { for (const res of clients.keys()) res.write(': ping\n\n'); }, 20000);

// ---------- 유틸 ----------
function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254')) return a.address;
    }
  }
  return 'localhost';
}
function joinUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/?$/, '/');
  const host = req && req.headers.host;
  if (host && !/^(localhost|127\.0\.0\.1)/.test(host)) {
    const proto = req.headers['x-forwarded-proto'] || 'http';
    return `${proto}://${host}/`;
  }
  return `http://${lanAddress()}:${PORT}/`;
}
function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 200000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); } });
  });
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json',
};
function serveStatic(req, res, pathname) {
  if (pathname === '/' || pathname === '/presenter') pathname = '/index.html';
  let file;
  try { file = path.normalize(path.join(PUBLIC_DIR, decodeURIComponent(pathname))); } catch { return json(res, 400, { error: 'bad path' }); }
  if (!file.startsWith(PUBLIC_DIR)) return json(res, 403, { error: 'forbidden' });
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return json(res, 404, { error: 'not found' });
    const ext = path.extname(file);
    const longCache = ['.webp', '.woff2', '.png', '.jpg'].includes(ext);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': longCache ? 'public, max-age=86400' : 'no-cache',
    });
    fs.createReadStream(file).pipe(res);
  });
}
const isPresenter = (body) => body && tokens.has(body.token);
const cleanText = (s, max) => String(s || '').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim().slice(0, max);
const cleanLine = (s, max) => String(s || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const rid = () => crypto.randomBytes(6).toString('hex');

// 이름으로 분임 찾기
function lookup(name) {
  const k = norm(name);
  return state.roster.filter((r) => norm(r.name) === k);
}

// ---------- CSV 내보내기 ----------
function csvCell(v) {
  const s = String(v == null ? '' : v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function exportCsv() {
  const rows = [];
  const push = (...cols) => rows.push(cols.map(csvCell).join(','));
  push(`${CFG.EVENT.year} ${CFG.EVENT.title} 결과`);
  push('내보낸 시각', new Date().toLocaleString('ko-KR'));
  push();
  push('[분임별 토의 결과]');
  push('분임', '주제', '분임장', ...CFG.FIELDS.map((f) => `${f.label}(${f.sub})`), '상태', '공감 수');
  PLAN.forEach((p, i) => {
    if (p.key !== 'report') return;
    const g = p.g, rep = state.reports[g] || {};
    const likes = Object.keys(state.responses[i + 1] || {}).length;
    push(`${g}분임`, CFG.GROUPS[g - 1].topic, rep.by || state.leaders[g] || '', ...CFG.FIELDS.map((f) => rep[f.key] || ''),
      rep.status === 'done' ? '제출 완료' : rep.status ? '작성 중' : '미작성', likes);
  });
  for (const [s, cfg] of Object.entries(INTERACTIONS)) {
    if (cfg.type === 'like') continue;
    const r = aggregate(Number(s));
    push();
    push(`[${s}쪽] ${cfg.title}`, `응답 ${r.total}명`);
    if (cfg.type === 'choice' || cfg.type === 'multi') {
      cfg.options.forEach((o, i) => push(o, r.counts[i]));
    } else if (cfg.type === 'text') {
      r.list.slice().reverse().forEach((o) => push(o.t));
    } else {
      r.words.forEach((w) => push(w.text, w.count));
    }
  }
  push();
  push('[분임원 개인 의견]');
  push('분임', '이름', ...CFG.FIELDS.map((f) => f.label));
  for (let g = 1; g <= NG; g++) for (const [nm, n] of Object.entries(state.notes[g] || {})) push(`${g}분임`, nm, ...CFG.FIELDS.map((f) => n[f.key] || ''));
  push();
  push('[분임 결과 댓글]');
  push('분임', '작성자', '댓글');
  for (let g = 1; g <= NG; g++) for (const c of state.comments[g] || []) if (!c.hidden) push(`${g}분임`, c.name || '익명', c.t);
  if (state.questions.length) {
    push();
    push('[질문]');
    state.questions.forEach((q) => push(q.text, q.name || '익명'));
  }
  push();
  push('[분임별 입장 인원]');
  groupsInfo().forEach((g) => push(`${g.g}분임`, g.joined.join(' / ')));
  return '﻿' + rows.join('\r\n');
}

// ---------- 협의회 결과 문서 (화면 보기·인쇄/PDF, Word 내려받기) ----------
const hx = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hxBr = (v) => hx(v).replace(/\r?\n/g, '<br>');
const kst = (d, opt) => d.toLocaleString('ko-KR', Object.assign({ timeZone: 'Asia/Seoul' }, opt));
function reportHtml(mode) {
  const E = CFG.EVENT, now = new Date();
  const ginfo = groupsInfo();
  const attendees = ginfo.reduce((a, g) => a + g.joined.length, 0);
  const rosterN = state.roster.length;
  const reportSlide = {};
  PLAN.forEach((p, i) => { if (p.key === 'report') reportSlide[p.g] = i + 1; });
  const slideOf = (key) => PLAN.findIndex((p) => p.key === key) + 1;
  const iceN = slideOf('ice'), opN = slideOf('opinion');
  const ice = iceN && INTERACTIONS[iceN] ? aggregate(iceN) : null;
  const op = opN && INTERACTIONS[opN] ? aggregate(opN) : null;

  const groupBlocks = CFG.GROUPS.map((G, i) => {
    const g = i + 1, rep = state.reports[g] || {}, gi = ginfo[i];
    const likes = Object.keys(state.responses[reportSlide[g]] || {}).length;
    const cms = (state.comments[g] || []).filter((c) => !c.hidden);
    const st = rep.status === 'done' ? '제출 완료' : rep.status ? '작성 중(미제출)' : '미작성';
    const lead = rep.by || state.leaders[g] || '';
    return `<div class="grp"><h3>${g}분임 · ${hx(G.topic)}</h3>
<table class="kv"><tr><th>분임장</th><td>${hx(lead) || '-'}</td><th>참여</th><td>${gi.joined.length}명${gi.roster ? ` / 명단 ${gi.roster}명` : ''}</td></tr>
<tr><th>참여자</th><td colspan="3">${hx(gi.joined.join(', ')) || '-'}</td></tr></table>
<table class="res"><tr>${CFG.FIELDS.map((f) => `<th>${hx(f.label)}<br><small>${hx(f.sub)}</small></th>`).join('')}</tr>
<tr>${CFG.FIELDS.map((f) => `<td>${(rep[f.key] || '').trim() ? hxBr(rep[f.key].trim()) : '<span class="muted">(작성 내용 없음)</span>'}</td>`).join('')}</tr></table>
<p class="meta">최종 의견 상태: ${st} · 공감 ${likes}명 · 댓글 ${cms.length}개</p>
${cms.length ? `<ul class="cm">${cms.map((c) => `<li>${hx(c.t)} <span class="muted">— ${hx(c.name || '익명')}</span></li>`).join('')}</ul>` : ''}</div>`;
  }).join('\n');

  const notesRows = [];
  for (let g = 1; g <= NG; g++) for (const [nm, n] of Object.entries(state.notes[g] || {})) {
    if (!CFG.FIELDS.some((f) => (n[f.key] || '').trim())) continue;
    notesRows.push(`<tr><td class="c">${g}분임</td><td class="c">${hx(nm)}</td>${CFG.FIELDS.map((f) => `<td>${hxBr((n[f.key] || '').trim())}</td>`).join('')}</tr>`);
  }
  const qs = state.questions.filter((q) => !q.hidden);

  const body = `
<p class="kicker">${hx(E.school)}</p>
<h1>${hx(E.year)} ${hx(E.title)} 협의회 결과</h1>
<p class="sub">${hx(E.theme1)} ${hx(E.theme2)}</p>
<h2>1. 개요</h2>
<table class="kv">
<tr><th>일시</th><td>${kst(now, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' })}</td><th>장소</th><td>&nbsp;</td></tr>
<tr><th>참석</th><td>${attendees}명${rosterN ? ` (명단 ${rosterN}명)` : ''}</td><th>분임</th><td>${CFG.GROUPS.length}개 분임</td></tr>
<tr><th>진행 순서</th><td colspan="3">${CFG.SECTIONS.map((s, i) => `${i + 1}. ${hx(s)}`).join('&nbsp;&nbsp; ')}</td></tr>
</table>
<h2>2. 분임별 협의 결과</h2>
${groupBlocks}
<h2>3. 전체 의견 수렴</h2>
${ice ? `<h3>${hx(INTERACTIONS[iceN].title)} <span class="muted">(${ice.total}명 응답)</span></h3>
<p>${ice.words.length ? ice.words.slice(0, 40).map((w) => `${hx(w.text)}${w.count > 1 ? `(${w.count})` : ''}`).join(', ') : '<span class="muted">응답 없음</span>'}</p>` : ''}
${op ? `<h3>${hx(INTERACTIONS[opN].title)} <span class="muted">(${op.total}명 · ${op.list.length}건, 익명)</span></h3>
${op.list.length ? `<ol>${op.list.slice().reverse().map((o) => `<li>${hx(o.t)}</li>`).join('')}</ol>` : '<p class="muted">응답 없음</p>'}` : ''}
${qs.length ? `<h3>질문</h3><ol>${qs.map((q) => `<li>${hx(q.text)} <span class="muted">— ${hx(q.name || '익명')}</span></li>`).join('')}</ol>` : ''}
<p class="foot">작성: ${kst(now, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })} 기준 자동 생성</p>
<h2 class="newpage">붙임. 분임원 개인 의견</h2>
${notesRows.length ? `<table class="res notes"><tr><th style="width:9%">분임</th><th style="width:11%">이름</th>${CFG.FIELDS.map((f) => `<th>${hx(f.label)}</th>`).join('')}</tr>${notesRows.join('')}</table>` : '<p class="muted">입력된 개인 의견이 없습니다.</p>'}`;

  const css = `
body{font-family:'맑은 고딕','Malgun Gothic','Pretendard',sans-serif;font-size:10.5pt;color:#111;line-height:1.55}
h1{font-size:19pt;text-align:center;margin:4pt 0 2pt}
.kicker{text-align:center;color:#555;margin:0}.sub{text-align:center;color:#224b99;font-weight:bold;margin:0 0 14pt}
h2{font-size:13pt;color:#1d3a7a;border-bottom:1.5pt solid #1d3a7a;padding-bottom:2pt;margin:18pt 0 8pt}
h3{font-size:11.5pt;margin:14pt 0 5pt;color:#111}
table{border-collapse:collapse;width:100%;margin:0 0 5pt}
th,td{border:0.75pt solid #9aa3b5;padding:4pt 6pt;vertical-align:top;text-align:left}
th{background:#eef2f8;font-weight:bold;white-space:nowrap}
table.kv th{width:12%}
table.res th{text-align:center;width:50%}
table.res th small{font-weight:normal;color:#666}
table.notes td{font-size:9.5pt}
td.c{text-align:center;white-space:nowrap}
.meta{color:#444;font-size:9.5pt;margin:2pt 0}
ul.cm{margin:2pt 0 6pt 14pt;padding:0;font-size:9.5pt}
.muted{color:#888}
.foot{margin-top:20pt;text-align:right;color:#888;font-size:9pt}
.grp{page-break-inside:avoid;break-inside:avoid}
h2,h3{page-break-after:avoid;break-after:avoid}
h2.newpage{page-break-before:always;break-before:page}`;

  if (mode === 'word') {
    return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>협의회 결과</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>@page Section1{size:595.3pt 841.9pt;margin:56pt 50pt 56pt 50pt}div.Section1{page:Section1}${css}</style></head>
<body><div class="Section1">${body}</div></body></html>`;
  }
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${hx(E.year)} ${hx(E.title)} 협의회 결과</title>
<style>${css}
@page{size:A4;margin:18mm 16mm}
@media screen{body{background:#eef1f6;margin:0}.paper{max-width:800px;margin:70px auto 40px;background:#fff;padding:48px 56px;box-shadow:0 6px 24px rgba(0,0,0,.08);border-radius:6px}}
.bar{position:fixed;top:0;left:0;right:0;display:flex;gap:8px;justify-content:center;padding:12px;background:#1d3a7a;z-index:9}
.bar button{font:inherit;font-size:14px;font-weight:bold;border:0;border-radius:8px;padding:9px 16px;cursor:pointer;background:#fff;color:#1d3a7a}
.bar span{color:#cfd8ee;font-size:13px;align-self:center}
@media print{.bar{display:none}.paper{margin:0;padding:0}h3,table,tr{page-break-inside:avoid}}
</style></head><body>
<div class="bar"><button onclick="print()">🖨 인쇄 · PDF로 저장</button><button onclick="location.href=location.href.replace('/api/report','/api/report.doc')">📄 Word(.doc) 내려받기</button><button onclick="location.reload()">↻ 최신 내용으로</button><span>PDF: 인쇄 창에서 대상 ‘PDF로 저장’ 선택</span></div>
<div class="paper">${body}</div></body></html>`;
}

// ---------- 원자료 Excel: 입력된 내용을 고치거나 합치지 않고 한 줄에 하나씩 ----------
function rawWorkbook() {
  const XLSX = require('./xlsx');
  const t = (ts) => (ts ? kst(new Date(ts), { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '');
  const F = CFG.FIELDS;
  const reportSlide = {};
  PLAN.forEach((p, i) => { if (p.key === 'report') reportSlide[p.g] = i + 1; });
  const sheets = [];

  // 1. 분임 최종 의견 (분임장 작성)
  const s1 = [['분임', '주제', '분임장', '상태', ...F.map((f) => f.label), '공감 수', '댓글 수', '마지막 저장']];
  CFG.GROUPS.forEach((G, i) => {
    const g = i + 1, rep = state.reports[g] || {};
    s1.push([g, G.topic, rep.by || state.leaders[g] || '', rep.status === 'done' ? '제출 완료' : rep.status ? '작성 중' : '미작성',
      ...F.map((f) => rep[f.key] || ''), Object.keys(state.responses[reportSlide[g]] || {}).length, (state.comments[g] || []).length, t(rep.ts)]);
  });
  sheets.push({ name: '분임 최종 의견', cols: [6, 22, 10, 10, 60, 60, 8, 8, 20], rows: s1 });

  // 2. 개인 의견
  const s2 = [['분임', '이름', ...F.map((f) => f.label), '저장 시각']];
  for (let g = 1; g <= NG; g++) for (const [nm, n] of Object.entries(state.notes[g] || {})) s2.push([g, nm, ...F.map((f) => n[f.key] || ''), t(n.ts)]);
  sheets.push({ name: '개인 의견', cols: [6, 10, 60, 60, 20], rows: s2 });

  // 3. 댓글
  const s3 = [['분임', '작성자', '댓글', '작성 시각', '숨김']];
  for (let g = 1; g <= NG; g++) for (const c of state.comments[g] || []) s3.push([g, c.name || '익명', c.t, t(c.ts), c.hidden ? '숨김' : '']);
  sheets.push({ name: '댓글', cols: [6, 10, 60, 20, 6], rows: s3 });

  // 4~. 슬라이드 응답 (응답자는 번호로만 표시: 익명 응답이므로 이름은 남기지 않음)
  for (const [sn, cfg] of Object.entries(INTERACTIONS)) {
    if (cfg.type === 'like') continue;
    const r = state.responses[sn] || {};
    const rows = [];
    let no = 0;
    const entries = Object.values(r).map((v) => [].concat(v));
    entries.sort((a, b) => ((a[0] && a[0].ts) || 0) - ((b[0] && b[0].ts) || 0));
    if (cfg.type === 'words' || cfg.type === 'text') {
      rows.push(['응답자', cfg.type === 'words' ? '입력 단어' : '내용', '입력 시각', '숨김']);
      for (const arr of entries) { no++; for (const o of arr) rows.push([no, o.t, t(o.ts), o.hidden ? '숨김' : '']); }
    } else {
      rows.push(['응답자', '선택']);
      for (const arr of entries) { no++; rows.push([no, arr.map((k) => cfg.options[k - 1]).join(', ')]); }
    }
    sheets.push({ name: `${sn}쪽 ${cfg.title}`.replace(/[\\/?*[\]:]/g, '').slice(0, 31).trim(), cols: [8, 60, 20, 6], rows });
  }

  // 질문
  if (state.questions.length) {
    const sq = [['질문', '작성자', '작성 시각', '처리']];
    state.questions.forEach((q) => sq.push([q.text, q.name || '익명', t(q.ts), q.done ? '완료' : '']));
    sheets.push({ name: '질문', cols: [60, 10, 20, 6], rows: sq });
  }

  // 입장 기록
  const sp = [['분임', '이름', '분임장', '입장 시각']];
  const seen = new Set();
  Object.values(state.people).slice().sort((a, b) => a.group - b.group || (a.ts || 0) - (b.ts || 0)).forEach((p) => {
    const key = p.group + '|' + p.name;
    if (seen.has(key)) return; seen.add(key);
    sp.push([p.group, p.name, state.leaders[p.group] === p.name ? '분임장' : '', t(p.ts)]);
  });
  sheets.push({ name: '입장 기록', cols: [6, 10, 8, 20], rows: sp });

  return XLSX.build(sheets);
}

// ---------- 라우팅 ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (req.method === 'GET' && p === '/events') {
    const presenter = tokens.has(url.searchParams.get('token'));
    res.writeHead(200, {
      'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache',
      Connection: 'keep-alive', 'X-Accel-Buffering': 'no',
    });
    res.write('retry: 2000\n\n');
    clients.set(res, { presenter, cid: cleanLine(url.searchParams.get('cid'), 64) });
    broadcast();
    req.on('close', () => { clients.delete(res); broadcast(); });
    return;
  }

  if (req.method === 'GET' && p === '/api/info') {
    return json(res, 200, { joinUrl: joinUrl(req), total: TOTAL_SLIDES });
  }

  if (req.method === 'GET' && p === '/api/export') {
    if (!tokens.has(url.searchParams.get('token'))) return json(res, 401, { error: '발표자 인증이 필요합니다.' });
    const fname = `자체평가회_결과_${new Date().toISOString().slice(0, 10)}.csv`;
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="result.csv"; filename*=UTF-8''${encodeURIComponent(fname)}`,
    });
    return res.end(exportCsv());
  }
  if (req.method === 'GET' && p === '/api/raw.xlsx') {
    if (!tokens.has(url.searchParams.get('token'))) return json(res, 401, { error: '발표자 인증이 필요합니다.' });
    const fname = `${CFG.EVENT.year}_자체평가회_원자료_${kst(new Date(), { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\D+/g, '')}.xlsx`;
    res.writeHead(200, {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="raw.xlsx"; filename*=UTF-8''${encodeURIComponent(fname)}`,
    });
    return res.end(rawWorkbook());
  }
  if (req.method === 'GET' && (p === '/api/report' || p === '/api/report.doc')) {
    if (!tokens.has(url.searchParams.get('token'))) return json(res, 401, { error: '발표자 인증이 필요합니다.' });
    if (p === '/api/report') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(reportHtml('view'));
    }
    const fname = `${CFG.EVENT.year}_자체평가회_협의회결과_${kst(new Date(), { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\D+/g, '')}.doc`;
    res.writeHead(200, {
      'Content-Type': 'application/msword; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="result.doc"; filename*=UTF-8''${encodeURIComponent(fname)}`,
    });
    return res.end('﻿' + reportHtml('word'));
  }

  if (req.method === 'GET' && p === '/qr.svg') {
    const svg = await QRCode.toString(joinUrl(req), { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1b2f5e', light: '#ffffff' } });
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-cache' });
    return res.end(svg);
  }

  if (req.method === 'POST' && p.startsWith('/api/')) {
    const body = await readBody(req);
    const action = p.slice(5);
    const cid = cleanLine(body.clientId, 64);
    const me = cid && state.people[cid];

    if (action === 'login') {
      if (String(body.pin) !== PIN) return json(res, 401, { error: '핀코드가 올바르지 않습니다.' });
      const token = crypto.randomBytes(16).toString('hex');
      tokens.add(token);
      state.tokens = [...tokens].slice(-20);
      save();
      return json(res, 200, { token });
    }
    if (action === 'check') return json(res, 200, { ok: isPresenter(body) });

    // ----- 참여자 입장 -----
    if (action === 'join') {
      const name = cleanLine(body.name, 20);
      if (!cid || !name) return json(res, 400, { error: '이름을 입력해 주십시오.' });
      const pick = Number(body.group);
      const hits = lookup(name);
      let group = null, matched = false;
      if (hits.length === 1) { group = hits[0].group; matched = true; }
      else if (hits.length > 1) {
        if (hits.some((h) => h.group === pick)) { group = pick; matched = true; }
        else return json(res, 200, { candidates: hits.map((h) => ({ group: h.group, note: h.note })) });
      } else if (pick >= 1 && pick <= NG) group = pick;
      else return json(res, 200, { notFound: true, rosterSize: state.roster.length });
      const real = hits.find((h) => h.group === group);
      const finalName = real ? real.name : name;
      state.people[cid] = { name: finalName, group, ts: Date.now() };
      save(); broadcast();
      return json(res, 200, { ok: true, name: finalName, group, matched });
    }
    if (action === 'leave') {
      if (cid) delete state.people[cid];
      save(); broadcast();
      return json(res, 200, { ok: true });
    }

    // ----- 분임장 -----
    if (action === 'claim') {
      if (!me) return json(res, 401, { error: '먼저 이름을 입력해 주십시오.' });
      const cur = state.leaders[me.group];
      if (cur && cur !== me.name) return json(res, 409, { error: `이미 ${cur} 선생님이 분임장으로 작성 중입니다.` });
      state.leaders[me.group] = me.name;
      save(); broadcast();
      return json(res, 200, { ok: true });
    }
    if (action === 'report') {
      if (!me) return json(res, 401, { error: '먼저 이름을 입력해 주십시오.' });
      if (state.leaders[me.group] !== me.name) return json(res, 403, { error: '분임장만 작성할 수 있습니다.' });
      const prev = state.reports[me.group] || {};
      const rep = { by: me.name, ts: Date.now(), status: body.submit ? 'done' : (prev.status || 'draft') };
      const f = body.fields || {};
      for (const fd of CFG.FIELDS) rep[fd.key] = cleanText(f[fd.key], 800);
      state.reports[me.group] = rep;
      save(); broadcast();
      return json(res, 200, { ok: true, status: rep.status });
    }

    // ----- 분임원 개인 의견 · 댓글 -----
    if (action === 'note') {
      if (!me) return json(res, 401, { error: '먼저 이름을 입력해 주십시오.' });
      const f = body.fields || {};
      const n = { ts: Date.now() };
      for (const fd of CFG.FIELDS) n[fd.key] = cleanText(f[fd.key], 600);
      (state.notes[me.group] = state.notes[me.group] || {})[me.name] = n;
      save(); broadcast();
      return json(res, 200, { ok: true });
    }
    if (action === 'comment') {
      const g = Number(body.g);
      const t = cleanText(body.text, 200);
      if (!(g >= 1 && g <= NG)) return json(res, 400, { error: 'bad group' });
      if (!t) return json(res, 400, { error: '댓글 내용을 입력해 주십시오.' });
      const name = body.anon || !me ? '' : me.name;
      (state.comments[g] = state.comments[g] || []).push({ id: rid(), t, name, ts: Date.now() });
      save(); broadcast();
      return json(res, 200, { ok: true });
    }

    // ----- 참여자 응답 -----
    if (action === 'respond') {
      const slide = Number(body.slide);
      const cfg = INTERACTIONS[slide];
      if (!cfg || !cid) return json(res, 400, { error: 'bad request' });
      if (slide !== state.slide) return json(res, 409, { error: '지금은 응답할 수 없는 화면입니다.' });
      if (state.reveal[slide]) return json(res, 409, { error: '정답이 공개되어 응답이 마감되었습니다.' });
      const bucket = (state.responses[slide] = state.responses[slide] || {});
      const v = body.value;
      if (cfg.type === 'choice') {
        const n = Number(v);
        if (!(n >= 1 && n <= cfg.options.length)) return json(res, 400, { error: 'bad value' });
        bucket[cid] = n;
      } else if (cfg.type === 'multi') {
        const arr = [...new Set([].concat(v).map(Number))].filter((n) => n >= 1 && n <= cfg.options.length);
        if (arr.length > cfg.max) return json(res, 400, { error: `최대 ${cfg.max}개까지 선택할 수 있습니다.` });
        if (arr.length) bucket[cid] = arr; else delete bucket[cid];
      } else if (cfg.type === 'like') {
        if (v) bucket[cid] = 1; else delete bucket[cid];
      } else if (cfg.type === 'text') {
        const t = cleanText(v, cfg.len);
        if (!t) return json(res, 400, { error: '내용을 입력해 주십시오.' });
        const arr = (bucket[cid] = bucket[cid] || []);
        if (arr.length >= cfg.max) return json(res, 429, { error: `최대 ${cfg.max}개까지 보낼 수 있습니다.` });
        arr.push({ id: rid(), t, ts: Date.now() });
      } else {
        const t = cleanLine(v, 20);
        if (!t) return json(res, 400, { error: '단어를 입력해 주십시오.' });
        if (cfg.chars && t.replace(/\s+/g, '').length > cfg.chars) return json(res, 400, { error: `${cfg.chars}글자 이내로 입력해 주십시오.` });
        const arr = (bucket[cid] = bucket[cid] || []);
        if (arr.length >= cfg.max) return json(res, 429, { error: `최대 ${cfg.max}개까지 보낼 수 있습니다.` });
        if (arr.some((w) => norm(w.t) === norm(t))) return json(res, 409, { error: '이미 보낸 단어입니다.' });
        arr.push({ t, ts: Date.now() });
      }
      save(); broadcast();
      return json(res, 200, { ok: true });
    }
    if (action === 'question') {
      const text = cleanText(body.text, 300);
      if (!text) return json(res, 400, { error: '내용을 입력해 주십시오.' });
      state.questions.push({ id: rid(), text, name: cleanLine(body.name, 20), ts: Date.now(), done: false });
      save(); broadcast();
      return json(res, 200, { ok: true });
    }

    // ----- 발표자 전용 -----
    if (!isPresenter(body)) return json(res, 401, { error: '발표자 인증이 필요합니다.' });
    if (action === 'slide') {
      const n = Number(body.slide);
      if (n >= 1 && n <= TOTAL_SLIDES) state.slide = n;
    } else if (action === 'reset') {
      // 응답 초기화: 모든 슬라이드 응답 + 모든 분임의 개인 의견·최종 의견·댓글을 지움 (명단·입장·분임장 지정은 유지)
      state.responses = {};
      state.reveal = {};
      state.notes = {};
      state.reports = {};
      state.comments = {};
      if (state.spotlight && state.spotlight.startsWith('o:')) state.spotlight = null;
      state.epoch = (state.epoch || 0) + 1;
    } else if (action === 'reveal') {
      const s = Number(body.slide);
      if (body.on && s in ANSWERS) state.reveal[s] = true; else delete state.reveal[s];
    } else if (action === 'ohide') {
      for (const bucket of Object.values(state.responses)) {
        for (const v of Object.values(bucket)) {
          if (!Array.isArray(v)) continue;
          const o = v.find((x) => x && x.id === body.id);
          if (o) o.hidden = true;
        }
      }
      if (state.spotlight === 'o:' + body.id) state.spotlight = null;
    } else if (action === 'qdone') {
      const q = state.questions.find((x) => x.id === body.id);
      if (q) q.done = !q.done;
    } else if (action === 'qdelete') {
      state.questions = state.questions.filter((x) => x.id !== body.id);
      if (state.spotlight === body.id) state.spotlight = null;
    } else if (action === 'spotlight') {
      state.spotlight = body.id || null;
    } else if (action === 'timer') {
      // 타이머는 슬라이드별로 따로: discuss(분임 토의) / note(개인 의견 입력)
      const tid = TIMER_DEFAULT[body.id] ? body.id : 'discuss';
      const t = state.timers[tid], now = Date.now();
      const left = () => (t.end ? Math.max(0, t.end - now) : t.left);
      if (body.op === 'set') { t.dur = Math.max(1, Math.min(120, Number(body.min) || TIMER_DEFAULT[tid])) * 60000; t.end = null; t.left = t.dur; }
      else if (body.op === 'start') { if (!t.end && t.left > 0) { t.end = now + t.left; t.left = null; } }
      else if (body.op === 'pause') { if (t.end) { t.left = left(); t.end = null; } }
      else if (body.op === 'add') { const d = (Number(body.min) || 1) * 60000; if (t.end) t.end = Math.max(now, t.end + d); else t.left = Math.max(0, t.left + d); }
      else if (body.op === 'reset') { t.end = null; t.left = t.dur; }
    } else if (action === 'roster') {
      if (typeof body.text === 'string') {
        const parsed = parseRoster(body.text);
        // 글은 있는데 한 명도 읽지 못했으면 기존 명단을 지우지 않고 형식을 안내
        if (!parsed.length && body.text.trim()) return json(res, 400, { error: `명단을 읽지 못했습니다. 이름(분임번호) 형식으로 입력해 주십시오. 예: 홍길동(1), 김철수(2) — 분임은 1~${NG}` });
        state.roster = parsed;
        fs.writeFile(ROSTER_LOCAL, '﻿# 이름(분임번호) 형식, * = 분임장\n' + rosterText() + '\n', () => {});
        state.leaders = {};
        applyRosterLeaders();
        // 이미 입장한 사람은 새 명단 기준으로 분임 재배정
        for (const p of Object.values(state.people)) {
          const hits = lookup(p.name);
          if (hits.length === 1) { p.group = hits[0].group; p.name = hits[0].name; }
        }
        save(); broadcast();
      }
      // 분임 번호가 범위를 벗어나 빠진 이름 안내
      const skipped = [...String(body.text || '').matchAll(NAME_GROUP)].filter((m) => { const g = Number(m[3]); return g < 1 || g > NG; }).map((m) => `${m[2].trim()}(${m[3]})`);
      return json(res, 200, { ok: true, count: state.roster.length, text: rosterText(), skipped });
    } else if (action === 'admin') {
      // 기본 명단(Render 설정 ROSTER 등)도 함께 보내 '이전 명단 불러오기'에서 되돌릴 수 있게
      let base = [];
      try { base = parseRoster(process.env.ROSTER || ''); } catch (_) { /* 없음 */ }
      if (!base.length) base = loadRoster();
      return json(res, 200, { roster: rosterText(), count: state.roster.length, people: Object.values(state.people), defaultRoster: rosterText(base), defaultCount: base.length });
    } else if (action === 'release') {
      delete state.leaders[Number(body.g)];
    } else if (action === 'reopen') {
      const r = state.reports[Number(body.g)];
      if (r) r.status = 'draft';
    } else if (action === 'chide') {
      const c = (state.comments[Number(body.g)] || []).find((x) => x.id === body.id);
      if (c) c.hidden = true;
    } else if (action === 'clearPeople') {
      state.people = {};
    } else {
      return json(res, 404, { error: 'unknown action' });
    }
    save(); broadcast();
    return json(res, 200, { ok: true });
  }

  if (req.method === 'GET') return serveStatic(req, res, p);
  json(res, 405, { error: 'method not allowed' });
});

server.listen(PORT, '0.0.0.0', () => {
  const url = process.env.PUBLIC_URL || `http://${lanAddress()}:${PORT}/`;
  console.log(`\n  ▶ ${CFG.EVENT.title} 발표 서버가 시작되었습니다.`);
  console.log(`  · 참여자 접속 주소 (QR): ${url}`);
  console.log(`  · 발표자 화면:          ${url.replace(/\/$/, '')}/presenter  (핀코드 ${PIN})`);
  console.log(`  · 명단: ${state.roster.length}명 등록됨 (roster.csv 또는 발표자 화면 '분임 관리'에서 입력)\n`);
});
