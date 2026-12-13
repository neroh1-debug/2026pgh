// 캐릭터 장식. 좌표는 1440×810 슬라이드 기준, h = 높이(px) 또는 w = 너비(px), d = 등장 지연(초)
// 키: 슬라이드 key (섹션 표지는 sec1~sec4). report 는 분임별 결과 7장 모두에 적용
(function () {
  const D = {
    cover:  [{ c: 'group_jump', x: 860, y: 96, h: 150 }],   // 표지: 제목 위 오른쪽
    ice:    [{ c: 'usagi', x: 64, y: 640, h: 150 }],        // 한 마디: 왼쪽 아래
    voices: [{ c: 'group_jump', x: 600, y: 152, h: 132 }],  // 마무리: 인사말 카드 위
    noteTime: [{ c: 'think', x: 380, y: 590, h: 220, d: 0.6, cls: 'still' }],     // 개인 의견 입력: 아래에서 빼꼼
    timer: [{ talk: true, x: 300, y: 610, w: 400, d: 0.7 }],                         // 분임 토의: 입을 뻐끔거리는 토의 장면(배경 없음, 아래에서 빼꼼)
    leaderWrite: [{ pen: true, x: 360, y: 572, h: 258, d: 0.9 }],                    // 분임장 의견 작성: 연필을 움직이며 필기(아래에서 빼꼼)
    report: [{ c: 'ball', x: 1170, y: 128, h: 104, d: 1.0 }],                         // 분임별 결과: 공 차는 친구
  };
  // 토의 장면 카드: 원본 장면 위에 벌린 입 그림을 번갈아 보여 말하는 것처럼 보이게 함
  const TALK = (p) => `<div class="talk a pop" style="left:${p.x}px;top:${p.y}px;width:${p.w}px;--d:${p.d}s">
    <img src="/img/deco/talk.png" alt="">
    <img class="m m1" src="/img/deco/talk_m1.png" alt="" style="left:28.00%;top:67.00%;width:6.50%">
    <img class="m m2" src="/img/deco/talk_m2.png" alt="" style="left:46.25%;top:42.00%;width:5.83%">
    <img class="m m3" src="/img/deco/talk_m3.png" alt="" style="left:64.67%;top:69.83%;width:6.50%">
    <span class="cr">©nagano / 2026 Chiikawa the Movie Film Partners</span>
  </div>`;
  // 필기하는 친구: 바탕 + 따로 움직이는 연필
  const PEN = (p) => `<div class="pen a pop" style="left:${p.x}px;top:${p.y}px;height:${p.h}px;--d:${p.d}s">
    <img src="/img/deco/write.png" alt=""><img class="pc" src="/img/deco/write_pen.png" alt="">
  </div>`;
  window.SLIDES.forEach((s) => {
    const list = D[s.key === 'sec' ? 'sec' + s.n : s.key];
    if (!list) return;
    s.html += list.map((p) => p.talk ? TALK(p) : p.pen ? PEN(p)
      : `<img class="deco a pop${p.cls ? ' ' + p.cls : ''}" src="/img/deco/${p.c}.png" alt="" style="left:${p.x}px;top:${p.y}px;height:${p.h}px;--d:${p.d || 0.8}s">`).join('');
  });
})();
