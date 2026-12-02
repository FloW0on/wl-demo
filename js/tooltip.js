// v5-final-9 C: 툴팁 = document.body 바로 아래 position: fixed 요소 (V2 · 지도 · V3 공용 배치 규칙).
// 이전에는 툴팁이 패널(.panel, overflow: hidden) 안의 absolute 요소라, 패널 경계를 넘는 부분이 잘렸음.
// 배치: 기준점(뷰포트 좌표) 오른쪽에 먼저, 넘치면 왼쪽으로 뒤집기 / 아래(dyDown)에 먼저, 넘치면 위(dyUp)로 뒤집기.
//       그래도 넘치면 뷰포트 안(여백 8px)으로 붙임.
const Tooltip = {
  MARGIN: 8,
  create(style = {}) {
    const el = d3.select(document.body).append("div").attr("class", "ftip");
    Object.entries(style).forEach(([k, v]) => el.style(k, v));
    const M = Tooltip.MARGIN;
    return {
      node: el.node(),
      show(html) { el.html(html).style("display", "block"); return this; },
      hide() { el.style("display", "none"); },
      place(x, y, { dx = 10, dyDown = 10, dyUp = 10 } = {}) {
        const n = el.node(), w = n.offsetWidth, h = n.offsetHeight, W = window.innerWidth, H = window.innerHeight;
        let left = x + dx;
        if (left + w > W - M) left = x - dx - w;
        left = Math.max(M, Math.min(left, W - M - w));
        let top = y + dyDown;
        if (top + h > H - M) top = y - dyUp - h;
        top = Math.max(M, Math.min(top, H - M - h));
        el.style("left", `${left}px`).style("top", `${top}px`);
        return this;
      },
    };
  },
};
