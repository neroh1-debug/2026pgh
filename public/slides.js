// 슬라이드 정의 (1440×810 캔버스 기준 좌표). 순서는 config.js의 PLAN을 따름.
// 애니메이션: class="a up|left|right|zoom|pop|fade|wipe|wipe-d", style="--d:지연(s)"
(function () {
  const C = window.CFG;
  const E = C.EVENT;
  const S = C.SURVEY;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SECN = (n) => `0${n}`;

  const H = (sec) => `<div class="hdr">${sec ? `${SECN(sec)} ${C.SECTIONS[sec - 1]}` : E.title}</div><div class="bar"></div>`;
  const T = (text, top = 162, d = 0.1) => `<h2 class="ttl a left" style="top:${top}px;--d:${d}s">${text}</h2>`;
  const TOTAL = (n) => `<div class="resp-total a fade" style="--d:.6s"><span data-total="${n}">0</span>명 참여</div>`;
  const SVNOTE = (t) => `<p class="abs a fade" style="left:70px;top:238px;margin:0;font-size:22px;font-weight:600;color:#6b7487;--d:.25s">${t}</p>`;
  // 세로 막대 (0~100% 기준), on = 강조
  const SVCOLS = (rows, color, h, d) => `<div class="sv-cols" style="--c:${color}">${rows.map((r, i) => `<div class="c${r.on ? ' on' : ''}"><b>${r.txt || (r.pct % 1 ? r.pct.toFixed(1) : r.pct)}<i>%</i></b><div class="b" style="height:${(r.pct / 100) * h}px;--d:${(d + i * 0.15).toFixed(2)}s"></div><span>${r.label}</span></div>`).join('')}</div>`;
  const QUIZ = () => `<div class="quiz-badge a down" style="--d:0s">QUIZ</div>`;
  const BARROWS = (n, options, top, rowH, startD = 0.5) => `
    <div class="choice-list" data-choice="${n}" style="top:${top}px">
      ${options.map((o, i) => `<div class="choice-row a left" style="height:${rowH}px;--d:${startD + i * 0.08}s" data-i="${i}">
        <span class="lab"><b class="no">${i + 1}</b>${esc(o)}</span><div class="choice-track"><div class="choice-fill"></div></div><div class="choice-num">0</div></div>`).join('')}
    </div>`;
  const CLOUD = (n, q, hint) => `
    <p class="big abs a up" style="left:0;right:0;top:176px;font-size:52px;color:#111;--d:.2s">${q}</p>
    <div class="cloud" data-cloud="${n}"></div>
    <div class="cloud-empty a fade" style="--d:.8s" data-empty="${n}">${hint}<span class="dots"><span>.</span><span>.</span><span>.</span></span></div>
    ${TOTAL(n)}`;
  const grp = (g) => C.GROUPS[g - 1];

  const builders = {
    cover: () => `
      <svg class="abs" width="1440" height="810" viewBox="0 0 1440 810" style="left:0;top:0">
        <line x1="1193" y1="0" x2="1193" y2="810" stroke="#ececec" stroke-width="2"/>
        <line x1="0" y1="563" x2="1440" y2="563" stroke="#ececec" stroke-width="2"/>
        <path d="M1193,810 A247,247 0 0 1 1440,563" fill="none" stroke="#e4e4e4" stroke-width="2"/>
        <path class="draw" style="--len:700;--d:.2s" d="M1219,-10 V330 A205,205 0 0 0 1424,535 H1460" fill="none" stroke="#eeeeee" stroke-width="52"/>
        <path class="draw" style="--len:1360;--d:.1s;--t:1.6s" d="M-10,588 H967 A200,200 0 0 1 1167,788 V830" fill="none" stroke="#224b99" stroke-width="50"/>
      </svg>
      <p class="abs a up" style="left:58px;top:236px;margin:0;font-size:36px;font-weight:600;--d:.5s">${E.year} ${E.title}</p>
      <h1 class="abs a up" style="left:50px;top:300px;margin:0;font-size:104px;font-weight:800;letter-spacing:-0.04em;line-height:1.2;--d:.75s">
        <span style="color:var(--navy)">${E.theme1}</span> <span style="color:var(--teal)">${E.theme2}</span></h1>
      <p class="abs a fade" style="left:62px;top:448px;margin:0;font-size:26px;font-weight:600;color:#7a8599;--d:1.2s">설문결과 소개 · 분임별 주제토의 · 토의결과 공유 · 차년도 의견수렴</p>
      <p class="abs a fade" style="left:92px;top:676px;margin:0;font-size:31px;font-weight:600;--d:1.4s">${E.school}</p>`,

    join: () => `${H(0)}${T('휴대폰으로 함께 참여하기')}
      <div class="join-steps">
        ${['QR 코드 스캔', '이름 입력', '함께 보기 · 참여하기']
          .map((a, i) => `<div class="jstep a left" style="--d:${0.4 + i * 0.25}s"><b>${i + 1}</b><h4>${a}</h4></div>`).join('')}
      </div>
      <div class="join-qr a zoom" style="--d:.5s"><img src="/qr.svg" alt="참여 QR"><div class="u" data-joinurl></div></div>
      <div class="join-live a up" style="--d:1.2s"><span class="dot"></span><b data-joined>0</b>명 입장
        <span class="jl-groups" data-jgroups></span></div>`,

    agenda: () => `
      <svg class="abs" width="1440" height="810" viewBox="0 0 1440 810" style="left:0;top:0">
        <line x1="420" y1="0" x2="420" y2="810" stroke="#ececec" stroke-width="2"/>
        <path d="M420,822 A200,200 0 0 1 620,622 H1440" fill="none" stroke="#e4e4e4" stroke-width="2"/>
        <path class="draw" style="--len:950;--d:.1s" d="M395,-10 V397 A200,200 0 0 1 195,597 H-10" fill="none" stroke="#224b99" stroke-width="50"/>
      </svg>
      <h2 class="abs a zoom" style="left:70px;top:88px;margin:0;font-size:80px;font-weight:800;color:var(--navy);line-height:1.15;--d:.4s">진행<br>순서</h2>
      ${[['설문결과 소개', '교육주체 설문으로 돌아본 2026학년도'], ['분임별 주제토의', '7개 분임 · 2026학년도 돌아보기와 2027학년도 제안'], ['토의결과 공유', '분임장 발표 · 공감 나누기'], ['차년도 교육활동 의견수렴', '2027학년도를 함께 그리기']]
        .map(([t, s], i) => `<div class="ag-row a right" style="top:${96 + i * 128}px;--d:${0.5 + i * 0.15}s"><b>0${i + 1}</b><div><div class="t">${t}</div><div class="s">${s}</div></div></div>`).join('')}`,

    ice: (n) => `${H(0)}${CLOUD(n, '올 한해 나의 교육활동을 <span class="hl">한 마디</span>로 표현한다면?', '휴대폰으로 떠오르는 한 마디를 보내 주십시오')}`,

    sec: (n, p) => `
      <svg class="abs" width="1440" height="810" viewBox="0 0 1440 810" style="left:0;top:0">
        <path class="draw" style="--len:1500;--d:.1s;--t:1.4s" d="M-10,520 H1040 A180,180 0 0 0 1220,340 V-10" fill="none" stroke="#224b99" stroke-width="44"/>
        <path class="draw" style="--len:700;--d:.4s" d="M1460,640 H1300 A120,120 0 0 0 1180,760 V830" fill="none" stroke="#eeeeee" stroke-width="40"/>
      </svg>
      <div class="sec-no a zoom" style="--d:.3s">${SECN(p.n)}</div>
      <h2 class="abs a up" style="left:100px;top:340px;margin:0;font-size:84px;font-weight:800;color:var(--navy);letter-spacing:-0.035em;--d:.55s">${C.SECTIONS[p.n - 1]}</h2>
      <p class="abs a fade" style="left:104px;top:578px;margin:0;font-size:30px;font-weight:600;color:#6b7487;--d:1s">${['교육주체 설문으로 돌아본 우리 학교의 한 해', '지나온 성장을 돌아보고, 함께할 도약을 설계합니다', '분임별 토의 결과 공유', '2027학년도 교육활동에 대한 선생님들의 의견 수렴'][p.n - 1]}</p>`,

    quiz: (n, p) => {
      const q = C.QUIZ[p.q];
      return `${H(1)}${QUIZ()}
        <p class="abs a up quiz-q" style="--d:.25s">${esc(q.title)}</p>
        ${BARROWS(n, q.options, 330, 84, 0.5)}${TOTAL(n)}`;
    },

    // ---------- 설문 결과 (2026 자공고 2.0 만족도 조사) ----------
    // 6쪽: 세 주체의 2025 → 2026 만족도 (한 축 위의 두 점)
    svOverall: () => {
      const lo = 90, hi = 100, x0 = 260, x1 = 860, y0 = 72, rowH = 112;
      const X = (v) => x0 + ((v - lo) / (hi - lo)) * (x1 - x0);
      const yEnd = y0 + rowH * 3 - 34;
      return `${H(1)}${T('2026 자공고 2.0 만족도 조사 결과')}${SVNOTE('문항별 긍정 응답 비율의 평균 · 긍정 응답 = 매우 만족 + 만족 + 보통')}
        <svg class="abs svc" style="left:70px;top:290px" width="1300" height="440" viewBox="0 0 1300 440">
          <g class="a fade" style="--d:.3s">
            ${[90, 92, 94, 96, 98, 100].map((t) => `<line x1="${X(t)}" x2="${X(t)}" y1="30" y2="${yEnd}" stroke="#e6eaf2"/><text x="${X(t)}" y="${yEnd + 28}" text-anchor="middle" class="ax">${t}${t === 100 ? '%' : ''}</text>`).join('')}
            <circle cx="${x0 + 6}" cy="6" r="7" fill="#fff" stroke="#7a8599" stroke-width="3"/><text x="${x0 + 22}" y="13" class="lg">2025</text>
            <circle cx="${x0 + 106}" cy="6" r="9" fill="#4a5468"/><text x="${x0 + 124}" y="13" class="lg">2026</text>
            <text x="985" y="13" text-anchor="middle" class="lg">전년 대비</text><text x="1180" y="13" text-anchor="middle" class="lg">지속 운영 희망</text>
          </g>
          ${S.overall.map((r, i) => {
            const y = y0 + i * rowH, a = X(r.y25), b = X(r.y26), d = r.y26 - r.y25;
            return `<g class="a fade" style="--d:${0.5 + i * 0.3}s">
              <rect x="0" y="${y - 22}" width="8" height="46" rx="4" fill="${r.color}"/>
              <text x="24" y="${y + 2}" class="who">${r.who}</text><text x="24" y="${y + 30}" class="n">${r.n}명 응답</text>
              <line x1="${a}" x2="${b}" y1="${y}" y2="${y}" stroke="${r.color}" stroke-width="5" opacity=".35"/>
              <circle cx="${a}" cy="${y}" r="9" fill="#fff" stroke="${r.color}" stroke-width="4"/>
              <circle cx="${b}" cy="${y}" r="13" fill="${r.color}" stroke="#fff" stroke-width="2"/>
              <text x="${a}" y="${y + 38}" text-anchor="middle" class="v25">${r.y25}</text>
              <text x="${b}" y="${y - 22}" text-anchor="middle" class="v26">${r.y26}</text>
              <text x="985" y="${y + 11}" text-anchor="middle" class="dl">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(r.dp)}<tspan class="u">%p</tspan></text>
              <text x="1180" y="${y + 11}" text-anchor="middle" class="dl">${r.keep.toFixed(1)}<tspan class="u">%</tspan></text></g>`;
          }).join('')}
        </svg>
        <div class="sv-take a up" style="--d:1.6s"><b>학생 만족도 상승</b>, 학부모·교원은 97% 안팎의 높은 수준 유지</div>`;
    },

    // 7쪽: 학생 — 상위·하위 문항 + 사교육 필요성 감소 학년별
    svStudent: () => {
      const st = S.student, col = S.overall[0].color;
      const lo = 80, hi = 100, x0 = 372, x1 = 690, rowH = 43;
      const X = (v) => x0 + ((v - lo) / (hi - lo)) * (x1 - x0);
      const block = (title, rows, top, d0) => `<g class="a fade" style="--d:${d0}s"><text x="0" y="${top}" class="gh">${title}</text>
        ${rows.map((r, i) => { const y = top + 37 + i * rowH; return `<text x="${x0 - 20}" y="${y + 8}" text-anchor="end" class="lb">${esc(r.label)}</text>
          <line x1="${x0}" x2="${x1}" y1="${y}" y2="${y}" stroke="#e6eaf2" stroke-width="2"/>
          <circle cx="${X(r.pct)}" cy="${y}" r="10" fill="${col}" stroke="#fff" stroke-width="2"/>
          <text x="${x1 + 22}" y="${y + 9}" class="vl">${r.pct.toFixed(1)}</text>`; }).join('')}</g>`;
      return `${H(1)}${T('학생: 만족도가 높은 문항과 낮은 문항')}${SVNOTE(`재학생 ${S.overall[0].n}명 · 15개 문항 중 상위 4개와 하위 4개 · 긍정 응답(보통 이상) 비율, %`)}
        <svg class="abs svc" style="left:70px;top:282px" width="790" height="490" viewBox="0 0 790 490">
          ${block('상위 4개', st.top, 22, 0.4)}${block('하위 4개', st.low, 246, 0.9)}
          <g class="a fade" style="--d:.4s">${[80, 90, 100].map((t) => `<text x="${X(t)}" y="462" text-anchor="middle" class="ax">${t}</text>`).join('')}</g>
        </svg>
        <div class="sv-card a right" style="left:910px;top:286px;width:460px;--d:1.3s"><h4>사교육 필요성 감소 효과 · 학년별</h4>
          ${SVCOLS(st.tutoring, col, 190, 1.5)}</div>
        <ul class="sv-notes a fade" style="left:914px;top:640px;width:370px;--d:2s"><li><b>3학년</b> 교내 면접·진로진학 프로그램 도움</li><li><b>1·2학년</b> 학력 향상 프로그램 활성화 필요</li></ul>`;
    },

    // 8쪽: 학부모 · 교원 — 강점과 눈여겨볼 문항
    svParentTeacher: () => {
      const [, p, t] = S.overall;
      const head = (r) => `<div class="ph"><span class="sw" style="background:${r.color}"></span><b>${r.who}</b><small>${r.n}명</small><em>${r.y26}<i>%</i></em></div>`;
      return `${H(1)}${T('학부모와 교원: 강점과 눈여겨볼 문항')}${SVNOTE('긍정 응답(매우 만족 + 만족 + 보통) 비율, %')}
        <div class="sv-panel a up" style="left:70px;--d:.4s">${head(p)}
          <h4>주요 문항</h4>
          ${S.parent.main.map((x) => `<div class="ln"><span>${esc(x.label)}</span><b>${x.pct.toFixed(1)}</b></div>`).join('')}
          <h4 class="w">눈여겨볼 문항 · 특성화 프로그램의 학력 향상 효과</h4>${SVCOLS(S.parent.effect, p.color, 118, 0.9)}</div>
        <div class="sv-panel a up" style="left:690px;--d:.8s">${head(t)}
          <h4>긍정 응답 100% 문항 ${S.teacher.full.length}개</h4>
          <div class="chips">${S.teacher.full.map((x) => `<span>${esc(x)}</span>`).join('')}</div>
          <h4 class="w">눈여겨볼 문항 · 업무 경감 노력</h4>${SVCOLS(S.teacher.workload, t.color, 118, 1.3)}</div>`;
    },

    // 9쪽: 요구의 변화
    svShift: () => `${H(1)}${T('2025 → 2026, 달라진 요구')}
      <div class="sv-shift">
        <div class="sh hd a fade" style="--c:transparent;--d:.2s"><span></span><span>2025학년도</span><span></span><span>2026학년도</span></div>
        ${S.shift.map((r, i) => `<div class="sh a up" style="--c:${S.overall[i].color};--d:${0.4 + i * 0.35}s"><div class="w">${S.overall[i].who}</div>
          <div class="f">${esc(r.from)}</div><div class="ar">→</div>
          <div class="t"><b>${esc(r.to)}</b><div>${r.detail.map((x) => `<span>${esc(x)}</span>`).join('')}</div></div></div>`).join('')}
      </div>`,

    groups: () => `${H(2)}${T('분임 구성')}
      <p class="abs a fade" style="left:70px;top:244px;margin:0;font-size:24px;font-weight:600;color:#6b7487;--d:.3s">휴대폰의 <b style="color:var(--navy)">우리 분임</b> 탭에서 내 분임과 토의 기록 확인</p>
      <div class="ggrid">
        ${C.GROUPS.map((g, i) => `<div class="gcard a up" style="--d:${0.35 + i * 0.07}s;--c:${g.color}" data-gcard="${i + 1}">
          <div class="no">${i + 1}<small>분임</small></div><div class="tp">${esc(g.topic)}</div>
          <div class="meta"><span data-gjoin>입장 0명</span><span data-glead></span></div></div>`).join('')}
      </div>`,

    guide: () => `${H(2)}${T('토의 진행 방법')}
      <div class="flow four">
        ${[['개인 의견 입력', '분임원 각자', '2026학년도 돌아보기<br>2027학년도 제안사항 입력'], ['의견 함께 보며 토론', '분임원 모두', '[모두의 의견 보기]로<br>확인하며 말로 토론'], ['최종 의견 정리', '분임장', '토론 내용을 요약하여<br>분임 최종 의견 작성'], ['실시간 공유', '전체', '전체 화면 공유<br>공감 ♥ · 댓글(익명 가능)']]
          .map(([h, who, s], i) => `<div class="fl f${i + 1} a up" style="--d:${0.4 + i * 0.25}s"><div class="n">${i + 1}</div><div class="who">${who}</div><div class="h">${h}</div><div class="s">${s}</div></div>${i < 3 ? `<div class="arr a fade" style="--d:${0.55 + i * 0.25}s">→</div>` : ''}`).join('')}
      </div>
      <div class="rules">
        <div class="ru a left" style="--d:1.5s"><b>입력 위치</b><span>휴대폰 <em>우리 분임</em> 탭 · 입력 후 <em>저장</em></span></div>
        <div class="ru a left" style="--d:1.7s"><b>입력 항목</b><span>${C.FIELDS.map((f) => f.label).join(' · ')}</span></div>
        <div class="ru a left" style="--d:1.9s"><b>작성 요령</b><span>분임장 최종 의견은 <em>항목별 3~5줄</em>, 짧은 문장으로 요약</span></div>
      </div>`,

    // 개인 의견 입력 시간 (5분 타이머)
    noteTime: () => `${H(2)}${T('개인 의견 입력 시간')}
      <div class="nt-wrap a zoom" style="--d:.2s">
        <div class="tm" data-timer="note">05:00</div>
        <div class="tm-bar"><div class="tm-fill" data-tfill="note"></div></div>
        <div class="tm-end" data-tend="note">입력 시간 종료</div>
      </div>
      <div class="nt-steps a right" style="--d:.5s">
        <div><b>1</b><span><em>① 나의 의견</em>에 ${C.FIELDS.map((f) => f.label).join(' · ')} 입력</span></div>
        <div><b>2</b><span><em>저장</em> → 우리 분임 의견에 바로 공유</span></div>
      </div>
      <div class="nt-groups a fade" style="--d:.9s"><div class="k">분임별 의견 저장 <b data-notecount>0</b>명</div>
        <div class="g">${C.GROUPS.map((g, i) => `<div class="ng" data-ng="${i + 1}" style="--c:${g.color}"><b>${i + 1}분임</b><span data-ngv>0/0</span><i><em data-ngbar></em></i></div>`).join('')}</div></div>`,

    // 분임장 최종 의견 작성 + 공유 화면 미리보기(예시)
    leaderWrite: () => {
      const g = C.GROUPS[0];
      const ex = {
        review: '· 지역 기관 연계 프로그램 참여 증가\n· 교과 연계 체험활동 정착\n· 일부 프로그램 사전 안내 부족',
        propose: '· 학기 초 연간 프로그램 안내 강화\n· 기관별 담당 교사 지정 운영\n· 우수 사례 공유회 개최',
      };
      return `${H(2)}${T('분임장 · 분임 의견 작성')}
      <div class="lw-steps">
        ${[
          ['<em>③ 분임 최종 의견</em>에서 <em>분임장으로 최종 의견 작성</em> 누르기'],
          [`${C.FIELDS.map((f) => f.label).join(' · ')}<br>항목별 3~5줄 정리 <small>(자동 저장)</small>`],
          ['<em>최종 의견 제출 · 전체 공유</em> 누르기'],
        ].map(([t], i) => `<div class="a right" style="--d:${0.3 + i * 0.12}s"><b>${i + 1}</b><span>${t}</span></div>`).join('')}
      </div>
      <div class="lw-groups a fade" style="--d:.9s"><div class="k">분임별 작성 현황</div>
        ${C.GROUPS.map((x, i) => `<div class="lg" data-lw="${i + 1}" style="--c:${x.color}"><b>${i + 1}분임</b><span data-lwst>작성 전</span></div>`).join('')}
      </div>
      <button class="lw-btn a up" style="--d:1.1s" data-lwprev>🖥 공유 화면 미리보기</button>
      <div class="lw-pop" data-lwpop><div class="lw-prev">
        <button class="lw-x" data-lwclose aria-label="닫기">✕</button>
        <div class="lw-cap"><span>공유 화면 미리보기</span><small>예시</small></div>
        <div class="lw-mock" style="--c:${g.color}">
          <div class="mh"><span class="no">1분임</span><span class="tp">${esc(g.topic)}</span><span class="by">분임장 ○○○ · 제출 완료</span></div>
          <div class="mc">${C.FIELDS.map((f) => `<div class="mf"><div class="fh"><b>${f.label}</b><small>${f.sub}</small></div><div class="fb">${esc(ex[f.key] || '')}</div></div>`).join('')}</div>
          <div class="mm"><span class="lk">♥ 공감 <b>12</b></span><span class="ck">💬 댓글 <b>2</b></span>
            <span class="cm">사례 공유회 꼭 필요합니다 <i>익명</i></span><span class="cm">좋은 제안입니다 <i>김○○</i></span></div>
        </div>
        <div class="lw-note">제출 즉시 <b>03 토의결과 공유</b> 화면과 모든 휴대폰에 표시 · 휴대폰에서 공감 ♥ · 댓글(익명 가능)</div>
      </div></div>`;
    },

    timer: () => `${H(2)}
      <div class="tm-wrap a zoom" style="--d:.2s">
        <div class="tm-k">분임별 주제토의</div>
        <div class="tm" data-timer="discuss">30:00</div>
        <div class="tm-bar"><div class="tm-fill" data-tfill="discuss"></div></div>
        <div class="tm-end" data-tend="discuss">토의 시간 종료</div>
      </div>
      <div class="tstat">
        ${C.GROUPS.map((g, i) => `<div class="ts a up" style="--d:${0.5 + i * 0.06}s;--c:${g.color}" data-ts="${i + 1}">
          <div class="no">${i + 1}</div><div class="tx"><div class="tp">${esc(g.topic)}</div><div class="st" data-tsst>대기</div></div></div>`).join('')}
      </div>`,

    shareAll: () => `${H(3)}${T('분임별 토의 결과 한눈에 보기')}
      <p class="abs a fade" style="left:70px;top:236px;margin:0;font-size:24px;font-weight:600;color:#6b7487;--d:.3s">분임장 발표 · <b style="color:var(--navy)">분임별 2~3분</b> · 카드를 누르면 해당 분임 화면으로 이동</p>
      <div class="sgrid">
        ${C.GROUPS.map((g, i) => `<div class="scard a up" style="--d:${0.3 + i * 0.07}s;--c:${g.color}" data-scard="${i + 1}">
          <div class="hd"><span class="no">${i + 1}분임</span><span class="st" data-sst>미작성</span></div>
          <div class="tp">${esc(g.topic)}</div><div class="pv" data-spv></div></div>`).join('')}
      </div>`,

    report: (n, p) => {
      const g = grp(p.g);
      return `${H(3)}
        <div class="rp-head a left" style="--d:.1s;--c:${g.color}"><span class="no">${p.g}분임</span><span class="tp">${esc(g.topic)}</span></div>
        <div class="rp-meta a fade" style="--d:.4s"><span data-rlead></span></div>
        <div class="rp-cols" data-report="${p.g}">
          ${C.FIELDS.map((f, i) => `<div class="rp a up" style="--d:${0.35 + i * 0.2}s;--c:${g.color}"><div class="h"><b>${f.label}</b><small>${f.sub}</small></div><div class="bd" data-f="${f.key}"></div></div>`).join('')}
        </div>
        <div class="cm-strip a fade" style="--d:.9s" data-comments="${p.g}">
          <div class="lk-k"><span class="h">♥</span> 공감 <b data-total="${n}">0</b><div class="burst"></div></div>
          <div class="cm-k">💬 댓글 <b data-cn>0</b></div>
          <div class="cm-items"></div><div class="cm-empty">휴대폰에서 공감 ♥ 과 댓글을 남겨 주십시오</div>
        </div>`;
    },

    prio: (n, p) => `${H(4)}
      <p class="abs a up" style="left:70px;top:150px;margin:0;font-size:46px;font-weight:800;color:var(--navy);--d:.2s">2027학년도에 가장 힘을 모아야 할 영역은?</p>
      <p class="abs a fade" style="left:72px;top:222px;margin:0;font-size:24px;font-weight:600;color:#6b7487;--d:.4s">휴대폰에서 최대 3개까지 골라 주세요</p>
      ${BARROWS(n, p.interact.options, 276, 52, 0.4)}${TOTAL(n)}`,

    opinion: (n) => `${H(4)}
      <p class="abs a up" style="left:70px;top:150px;margin:0;font-size:46px;font-weight:800;color:var(--navy);--d:.2s">2027학년도 교육활동에 바라는 점</p>
      <p class="abs a fade" style="left:72px;top:222px;margin:0;font-size:24px;font-weight:600;color:#6b7487;--d:.4s">익명 · 자유 서술 · 1인 최대 3개</p>
      <div class="wall" data-wall="${n}"></div>
      <div class="wall-more" data-wmore></div>
      <div class="cloud-empty a fade" style="--d:.8s;top:470px" data-empty="${n}">휴대폰으로 의견을 보내 주십시오<span class="dots"><span>.</span><span>.</span><span>.</span></span></div>
      ${TOTAL(n)}`,

    // 학생·학부모의 목소리: 말풍선이 한꺼번에 흩어져 나타나고, 가운데에 선생님들께 드리는 인사
    voices: () => {
      const V = C.VOICES || [];
      const rot = (i) => (((i * 37) % 9) - 4) * 0.7; // -2.8 ~ 2.8도, 고정값
      return `<div class="vo-wrap" data-voices>
        ${V.map((v, i) => `<div class="vbub a pop ${v.who === '학부모' ? 'p' : 's'}${v.thanks ? ' th' : ''}${v.t.length > 45 ? ' long' : ''}" style="--d:${(0.25 + ((i * 7) % 5) * 0.03).toFixed(2)}s">
          <div class="in${i % 2 ? ' r' : ''}" style="--r:${rot(i)}deg">${v.who === '학부모' ? '<b class="who">학부모</b>' : ''}${esc(v.t)}${v.n > 1 ? `<span class="cnt3">×${v.n}</span>` : ''}</div></div>`).join('')}
        <div class="vo-center a zoom" style="--d:1.1s">
          <div class="k">학생 · 학부모가 전한 목소리</div>
          <h2>선생님, 올 한 해<br><span>정말 수고 많으셨습니다</span></h2>
          <p>지나온 성장은 선생님들의 열정 덕분입니다</p>
          <small>2026 교육주체 설문 서술형 응답</small>
        </div>
      </div>`;
    },

    end: () => `
      <svg class="abs" width="1440" height="810" viewBox="0 0 1440 810" style="left:0;top:0">
        <path class="draw" style="--len:1360;--d:.1s;--t:1.6s" d="M-10,588 H967 A200,200 0 0 1 1167,788 V830" fill="none" stroke="#224b99" stroke-width="50"/>
        <path class="draw" style="--len:700;--d:.3s" d="M1219,-10 V330 A205,205 0 0 0 1424,535 H1460" fill="none" stroke="#eeeeee" stroke-width="52"/>
      </svg>
      <p class="abs a up" style="left:96px;top:214px;margin:0;font-size:40px;font-weight:700;--d:.3s"><span style="color:var(--navy)">${E.theme1}</span> <span style="color:var(--teal)">${E.theme2}</span></p>
      <h1 class="abs a zoom" style="left:86px;top:280px;margin:0;font-size:128px;font-weight:800;color:var(--navy-d);letter-spacing:-0.04em;--d:.6s">감사합니다</h1>
      <p class="abs a fade" style="left:96px;top:458px;margin:0;font-size:28px;font-weight:600;color:#6b7487;--d:1.1s">오늘 모아 주신 의견은 2027학년도 교육계획에 반영하겠습니다</p>
      <p class="abs a fade" style="left:92px;top:676px;margin:0;font-size:31px;font-weight:600;--d:1.4s">${E.year} ${E.school}</p>`,
  };

  window.SLIDES = C.PLAN.map((p, i) => Object.assign({}, p, { html: builders[p.key](i + 1, p) }));
})();
