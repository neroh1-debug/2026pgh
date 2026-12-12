// 캐릭터 장식. 좌표는 1440×810 슬라이드 기준, h = 높이(px) 또는 w = 너비(px), d = 등장 지연(초)
// 키: 슬라이드 key (섹션 표지는 sec1~sec4). report 는 분임별 결과 7장 모두에 적용
(function () {
  const D = {
    cover:  [{ c: 'group_jump', x: 860, y: 96, h: 150 }],   // 표지: 제목 위 오른쪽
    ice:    [{ c: 'usagi', x: 64, y: 640, h: 150 }],        // 한 마디: 왼쪽 아래
    voices: [{ c: 'group_jump', x: 600, y: 152, h: 132 }],  // 마무리: 인사말 카드 위
    noteTime: [{ c: 'think', x: 380, y: 590, h: 220, d: 0.6, cls: 'still' }],     // 개인 의견 입력: 아래에서 빼꼼
    timer: [{ talk: true, x: 330, y: 598, w: 360, d: 0.7 }],                         // 분임 토의: 입을 뻐끔거리는 토의 장면
    leaderWrite: [{ c: 'write', x: 470, y: 640, h: 150, d: 1.2, cls: 'flat paper' }], // 분임장 의견 작성: 필기하는 친구
    report: [{ c: 'ball', x: 1170, y: 128, h: 104, d: 1.0 }],                         // 분임별 결과: 공 차는 친구
  };
  // 토의 장면 카드: 원본 장면 위에 벌린 입 그림을 번갈아 보여 말하는 것처럼 보이게 함
  const TALK = (p) => `<div class="talk a pop" style="left:${p.x}px;top:${p.y}px;width:${p.w}px;--d:${p.d}s">
    <img src="/img/deco/talk.jpg" alt="">
    <img class="m m1" src="/img/deco/talk_m1.png" alt="" style="left:28.00%;top:62.04%;width:6.50%">
    <img class="m m2" src="/img/deco/talk_m2.png" alt="" style="left:46.25%;top:38.89%;width:5.83%">
    <img class="m m3" src="/img/deco/talk_m3.png" alt="" style="left:64.67%;top:64.66%;width:6.50%">
  </div>`;
  window.SLIDES.forEach((s) => {
    const list = D[s.key === 'sec' ? 'sec' + s.n : s.key];
    if (!list) return;
    s.html += list.map((p) => p.talk ? TALK(p)
      : `<img class="deco a pop${p.cls ? ' ' + p.cls : ''}" src="/img/deco/${p.c}.png" alt="" style="left:${p.x}px;top:${p.y}px;height:${p.h}px;--d:${p.d || 0.8}s">`).join('');
  });
})();
