// 캐릭터 장식. 좌표는 1440×810 슬라이드 기준, h = 높이(px), d = 등장 지연(초)
// 키: 슬라이드 key (섹션 표지는 sec1~sec4)
(function () {
  const D = {
    cover:  [{ c: 'group_jump', x: 860, y: 96, h: 150 }],   // 1쪽 표지: 제목 위 오른쪽
    ice:    [{ c: 'usagi', x: 64, y: 640, h: 150 }],        // 4쪽 한 마디: 왼쪽 아래
    voices: [{ c: 'group_jump', x: 600, y: 152, h: 132 }],  // 마무리: 인사말 카드 위
    noteTime: [{ c: 'think', x: 380, y: 590, h: 220, d: 0.6, cls: 'still' }], // 개인 의견 입력: 아래에서 빼꼼
  };
  window.SLIDES.forEach((s) => {
    const list = D[s.key === 'sec' ? 'sec' + s.n : s.key];
    if (!list) return;
    s.html += list.map((p) => `<img class="deco a pop${p.cls ? ' ' + p.cls : ''}" src="/img/deco/${p.c}.png" alt="" style="left:${p.x}px;top:${p.y}px;height:${p.h}px;--d:${p.d || 0.8}s">`).join('');
  });
})();
