// V2 개요 산점도: 39개 영역. x = 최다 국가 비율, y = 최다 리뷰어 비율 (taster 있는 리뷰 기준).
// 점 크기 = 고정 4.5px, 색 = #555 (v5-final-7), 점 모양 = 어댑터 노드 범주 (지도 글자와 같은 명도 체계):
//   품종 = 진한 채움 / 장소 = 진한 채움 + 굵은 테두리 / 표기 = 흰 사각형 + 진한 테두리 / 묘사어 = 옅은 채움 / fallback = 흰색 점선 원.
// y = x 대각선 위 = 국가보다 리뷰어로 설명됨.
function createV2(container, data, opts) {
  const el = d3.select(container);
  el.selectAll(".placeholder").remove();
  const svg = el.append("svg").style("position", "absolute").style("inset", 0);
  // v5-final-9 C: 툴팁 = body 바로 아래 fixed (이전: 패널 안 absolute → 1200에서 왼쪽으로 뒤집으면 #v2 overflow: hidden에 잘림). 모양은 이전 그대로
  const tip = Tooltip.create({ background: "rgba(255,255,255,.95)", border: "1px solid #ccc", padding: "4px 6px", "max-width": "230px", "box-shadow": "none" });
  let highlighted = null, selected = null, second = null, width, height, g;
  // v5-final-5 C: 클릭·호버 = 커서에서 가장 가까운 점(d3.Delaunay, 반경 HIT_R px). 반경 밖 클릭 = 해제 (v5-final-3 1 규칙 그대로)
  const HIT_R = 15;
  let delaunay = null, dpts = [];
  const nearest = ev => {
    if (!delaunay) return null;
    const [mx, my] = d3.pointer(ev, svg.node()), i = delaunay.find(mx, my);
    return i >= 0 && Math.hypot(dpts[i][0] - mx, dpts[i][1] - my) <= HIT_R ? dpts[i][2] : null;
  };
  svg.on("click", ev => { const d = nearest(ev); opts.onClick && opts.onClick(d ? d.cluster : null, ev); })
    .on("mousemove", ev => { const d = nearest(ev); svg.style("cursor", d ? "pointer" : null); opts.onHover(d ? d.cluster : null); })
    .on("mouseleave", () => { svg.style("cursor", null); opts.onHover(null); });

  const nodes = data.nodes;
  // v5-final-7 B: 크기 채널 제거 — 모든 점 반지름 4.5px (리뷰 수는 툴팁에)
  const R_PT = 4.5, rOf = () => R_PT;
  // 이름의 종류 → 점 모양 (채움·테두리만, 색 추가 없음)
  const A = c => data.adapter.byId.get(c);
  const kind = d => { const a = A(d.cluster); return !a.node_word ? "fallback" : a.fallback ? "fallback" : a.node_category; };
  const STYLE = {        // v3: 채움 = 범주 색 (js/palette.js), 표기는 사각형, 대체는 흰 채움 + 점선 회색 테두리
    variety: { fill: Palette.category.variety, stroke: "#fff", sw: 0.8, dash: null, sym: d3.symbolCircle },
    place: { fill: Palette.category.place, stroke: "#fff", sw: 0.8, dash: null, sym: d3.symbolCircle },
    designation: { fill: Palette.category.designation, stroke: "#fff", sw: 0.8, dash: null, sym: d3.symbolSquare },
    descriptor: { fill: Palette.category.descriptor, stroke: "#fff", sw: 0.8, dash: null, sym: d3.symbolCircle },
    fallback: { fill: "#fff", stroke: Palette.category.fallback, sw: 1.2, dash: "2,2", sym: d3.symbolCircle },
  };
  // v4: 모양 = 범주(품종 채운 원 / 표기 채운 사각형 / 묘사어 빈 원 / 대체 점선 원), 색 = 구의 대표 향 계열(dominant_family, 없으면 회색)
  const SHAPE = {
    variety: { sym: d3.symbolCircle, filled: true }, place: { sym: d3.symbolCircle, filled: true },
    designation: { sym: d3.symbolSquare, filled: true }, descriptor: { sym: d3.symbolCircle, filled: false },
    fallback: { sym: d3.symbolCircle, filled: false, dash: "2,2" },
  };
  // v5-final-7 B: 색 채널 제거 — 모든 점 #555 (대표 향 색은 V2에서 쓰지 않음)
  const PT_COL = "#555", famCol = () => PT_COL;
  const KIND_LABEL = STR.category;      // v5-final-2: 화면 글자는 js/strings.js
  const nameOf = d => A(d.cluster).node_word || STR.detail.noName;
  const single = d => d.top_taster_countries === 1;      // 최다 리뷰어가 한 나라만 맡음 → 리뷰어·국가 구분 불가

  const dist = d => d.top_taster_share_t - d.top_country_share_t;
  // v5-final-9 B: 고정 이름표 = 리뷰어 문체 영역(y ≥ 0.5 이고 y > x) 안의 구만 (= 지도 출처 부제 대상, data.styleOf).
  //   이전: 대각선에서 먼 점 위쪽 4개 + 아래쪽 2개. 배치 규칙(후보 4자리, 점·이름표·주석 회피, 자리 없으면 생략)은 그대로
  const inZone = d => d.top_taster_share_t >= 0.5 && d.top_taster_share_t > d.top_country_share_t;
  // v5-final-9 B': 선택이 없을 때 고정 이름표를 그리지 않음 (영역 주석 셋째 줄이 "호버·클릭으로 이름"을 안내). 규칙은 플래그로만 끔
  const STATIC_LABELS = false;
  const labelled = new Set(STATIC_LABELS ? nodes.filter(inZone).map(d => d.cluster) : []);

  function render() {
    ({ width, height } = container.getBoundingClientRect());
    svg.attr("width", width).attr("height", height).selectAll("*").remove();
    g = svg.append("g");
    // v4-final-3: 범례를 데이터 영역 밖(축 제목 아래 띠)으로. 먼저 범례 줄 수를 정하고 그만큼 아래 여백을 늘림
    const LG_X = 16, LG_ROW = 14;
    const lg = g.append("g").attr("class", "v2legend");
    const maxW = width - LG_X - 10;
    let lx = 0, ly = 0;
    // v5-final-2 D: 모양 4개(● Variety ■ Designation ○ Descriptor ◌ Fallback). v5-final-7 B: 색 견본·size 줄 삭제, 음영 견본 추가
    const items = [...["variety", "designation", "descriptor", "fallback"].map(k => ({ k })), { zone: true, text: STR.v2.zone }];
    for (const it of items) {
      const k = it.k;
      const item = lg.append("g");
      let x0 = 0;
      if (k) {
        item.append("path").attr("transform", "translate(4,0)").attr("d", d3.symbol(SHAPE[k].sym, 50)())
          .attr("fill", SHAPE[k].filled ? "#777" : "#fff").attr("stroke", "#777").attr("stroke-width", SHAPE[k].filled ? 0.8 : 1.5)
          .attr("stroke-dasharray", SHAPE[k].dash);
        x0 = 11;
      } else if (it.zone) {
        item.append("rect").attr("x", 0).attr("y", -4).attr("width", 10).attr("height", 8)
          .attr("fill", "#000").attr("fill-opacity", 0.05).attr("stroke", "#ccc").attr("stroke-width", 0.5);
        x0 = 13;
      }
      const t = item.append("text").attr("x", x0).attr("y", 0).attr("dominant-baseline", "central")
        .attr("font-size", 10).attr("fill", "#444").text(k ? KIND_LABEL[k] : it.text);
      const w = x0 + t.node().getComputedTextLength() + 10;
      if (lx > 0 && (lx + w > maxW || it.brk)) { lx = 0; ly += LG_ROW; }     // 색 견본은 새 줄에서 시작
      item.attr("transform", `translate(${lx},${ly})`);
      lx += w;
    }
    const lgRows = ly / LG_ROW + 1;
    const m = { top: 30, right: 14, bottom: 44 + lgRows * LG_ROW + 2, left: 56 };     // 아래: x축 눈금 + 축 제목 + 범례 띠
    lg.attr("transform", `translate(${LG_X},${height - lgRows * LG_ROW + LG_ROW / 2 - 4})`);
    const side = Math.min(width - m.left - m.right, height - m.top - m.bottom);      // 정사각형: 대각선이 45도
    const ox = m.left + (width - m.left - m.right - side) / 2;
    const x = d3.scaleLinear().domain([0, 1]).range([ox, ox + side]);
    const y = d3.scaleLinear().domain([0, 1]).range([m.top + side, m.top]);

    g.append("g").attr("class", "axis").attr("transform", `translate(0,${m.top + side})`)
      .call(d3.axisBottom(x).ticks(5, "%").tickSizeOuter(0)).call(a => a.selectAll("text").attr("font-size", 10));
    g.append("g").attr("class", "axis").attr("transform", `translate(${ox},0)`)
      .call(d3.axisLeft(y).ticks(5, "%").tickSizeOuter(0)).call(a => a.selectAll("text").attr("font-size", 10));
    g.append("text").attr("x", ox + side / 2).attr("y", m.top + side + 34).attr("text-anchor", "middle")
      .attr("font-size", 11).attr("fill", "#555").text(STR.v2.x);
    g.append("text").attr("transform", `translate(${ox - 40},${m.top + side / 2}) rotate(-90)`).attr("text-anchor", "middle")
      .attr("font-size", 11).attr("fill", "#555").text(STR.v2.y);

    // v5-final-7 B: 리뷰어 문체 영역(y ≥ 0.5 이고 y > x) 음영 — 점보다 아래 층
    g.append("path").attr("class", "zone").style("pointer-events", "none")
      .attr("d", d3.line()([[x(0), y(0.5)], [x(0.5), y(0.5)], [x(1), y(1)], [x(0), y(1)]]) + "Z")
      .attr("fill", "#000").attr("fill-opacity", 0.05);
    g.append("line").attr("x1", x(0)).attr("y1", y(0)).attr("x2", x(1)).attr("y2", y(1))
      .attr("stroke", "#bbb").attr("stroke-dasharray", "3,3");
    // v5-final-3 2: 대각선 양쪽 주석 — 점·이름표와 겹치지 않는 첫 자리를 2차원으로 찾음.
    //   주석이 이름표보다 먼저 자리를 잡음(작은 창에서 점·이름표를 모두 피하는 자리가 없어서). 이름표는 주석을 피해 다른 자리 또는 생략
    //   (v5-final-2는 x=3% 한 열만 찾아, 창 높이가 낮으면(예: 1200×700) 모든 자리가 점과 겹쳐 왼쪽 위 주석이 그려지지 않았음)
    //   왼쪽 위 = 상자 오른쪽 아래 모서리가 대각선 위, 왼쪽 위 모서리에서 가까운 순 / 오른쪽 아래 = 상자 왼쪽 위 모서리가 대각선 아래, 오른쪽 아래 모서리에서 가까운 순
    const ptBox = nodes.map(d => { const r = rOf(d), px = x(d.top_country_share_t), py = y(d.top_taster_share_t);
      return { x0: px - r - 2, x1: px + r + 2, y0: py - r - 2, y1: py + r + 2 }; });
    const notes = [];
    const note = (text, side, extra) => {      // v5-final-9 B': extra = 두 줄 제목 아래 회색 줄
      measureCtx.font = `400 11px ${getComputedStyle(document.body).fontFamily}`;
      const mw = l => measureCtx.measureText(l).width + 2;
      // 한 줄로 먼저, 자리가 없으면 가운데 단어에서 나눈 두 줄로.
      // extra가 있으면 제목 두 줄 + 회색 한 줄, 막히면 회색 글을 줄바꿈 (1440·1200 모두 한 줄은 years·black 점에 막힘)
      const ws = text.split(" "), cut = Math.ceil(ws.length / 2);
      const two = [ws.slice(0, cut).join(" "), ws.slice(cut).join(" ")];
      const wrap = (t, maxW) => t.split(" ").reduce((ls, w) => {
        const last = ls[ls.length - 1];
        if (last != null && mw(last + " " + w) <= maxW) ls[ls.length - 1] = last + " " + w; else ls.push(w);
        return ls; }, []);
      //   줄바꿈 폭 = 제목 폭, 막히면 80% · 60% (1200에서는 제목 폭으로 감싸도 years 점에 막힘)
      const tw = d3.max(two, mw);
      const variants = extra ? [[...two, extra], ...[1, 0.8, 0.6].map(f => [...two, ...wrap(extra, tw * f)])] : [[text], two];
      const nGrey = lines => extra ? lines.length - 2 : 0;
      const top = Math.max(y(1) - 4, 28), STEP = 2, LH = 13;
      const obst = [...ptBox, ...notes];       // 주석이 먼저: 점만 피함
      const ov = (o, b) => o.x0 < b.x1 && b.x0 < o.x1 && o.y0 < b.y1 && b.y0 < o.y1;
      for (const lines of variants) {
        const ws2 = lines.map(mw), w = d3.max(ws2), h = LH * lines.length;
        const cands = [];
        for (let x0 = x(0) + 4; x0 + w <= x(1) + 4; x0 += STEP) for (let y0 = top; y0 + h <= y(0) - 1; y0 += STEP) {
          const b = { x0, x1: x0 + w, y0, y1: y0 + h }, cx = x.invert((b.x0 + b.x1) / 2), cy = y.invert((b.y0 + b.y1) / 2);
          // 줄마다 상자 (v5-final-9: 들쭉날쭉한 줄 끝 — 직사각형 하나로 보지 않음)
          const lb = ws2.map((lw, i) => ({ x0, x1: x0 + lw, y0: y0 + LH * i, y1: y0 + LH * (i + 1) }));
          // 상자 중심이 대각선의 맞는 쪽(여유 0.06)
          // v5-final-7 B: 위 주석은 음영 영역 안 — 줄마다 오른쪽 아래 모서리가 y ≥ 0.5 이고 y > x
          const inZone = side !== "above" || lb.every(q => y.invert(q.y1) >= 0.5 && y.invert(q.y1) > x.invert(q.x1));
          if (inZone && (side === "above" ? cy > cx + 0.06 : cy < cx - 0.06))
            cands.push({ b, lb, d: side === "above" ? Math.hypot(b.x0 - x(0), b.y0 - y(1)) : Math.hypot(x(1) - b.x1, y(0) - b.y1) });
        }
        cands.sort((p, q) => p.d - q.d);
        const hit = cands.find(({ lb }) => !lb.some(q => obst.some(o => ov(o, q))));
        if (!hit) continue;
        const b = hit.b;
        const t = g.append("text").attr("class", "diag-note").style("pointer-events", "none").attr("font-size", 11).attr("fill", "#555");
        const tsp = lines.map((l, i) => t.append("tspan").attr("x", b.x0 + 1).attr("y", b.y0 + LH * i + LH / 2).attr("dominant-baseline", "central")
          .attr("fill", i >= lines.length - nGrey(lines) ? "#999" : null).text(l));
        // v5-final-7 B: 피할 상자 = 계산 상자 ∪ 실제 글리프 상자 + 1px. v5-final-9: 줄마다
        tsp.forEach((ts, i) => { const q = hit.lb[i], gb = ts.node().getBBox();
          notes.push({ x0: Math.min(q.x0, gb.x) - 1, x1: Math.max(q.x1, gb.x + gb.width) + 1, y0: Math.min(q.y0, gb.y) - 1, y1: Math.max(q.y1, gb.y + gb.height) + 1 }); });
        return;
      }
      console.info("V2 note: no free spot for", text);
    };
    note(STR.v2.above, "above", STR.v2.zoneCount(nodes.filter(inZone).length));
    note(STR.v2.below, "below");

    const area = r => Math.PI * r * r;
    // 큰 표식 먼저, 작은 표식 나중 (큰 표식이 작은 점을 가리지 않게)
    // v5-final-5 C: 채운 표식 = 흰 1px 테두리 / 빈 표식 = 색 테두리 + 뒤에 흰 1px 띠(같은 모양, 선 굵기 +2). 마우스는 svg가 받음(Delaunay)
    const ptG = g.append("g").attr("class", "pts").style("pointer-events", "none").selectAll("g.ptg").data([...nodes].sort((a, b) => b.n - a.n), d => d.cluster)
      .join("g").attr("class", "ptg").attr("transform", d => `translate(${x(d.top_country_share_t)},${y(d.top_taster_share_t)})`);
    const sym = d => d3.symbol(SHAPE[kind(d)].sym, area(rOf(d)))();
    ptG.filter(d => !SHAPE[kind(d)].filled).append("path").attr("class", "halo").attr("d", sym)
      .attr("fill", "#fff").attr("stroke", "#fff").attr("stroke-width", 1.8 + 2);
    ptG.append("path").attr("class", "pt").attr("d", sym)
      .attr("fill", d => SHAPE[kind(d)].filled ? famCol(d) : "#fff")
      .attr("stroke", d => SHAPE[kind(d)].filled ? "#fff" : famCol(d)).attr("stroke-width", d => SHAPE[kind(d)].filled ? 1 : 1.8)
      .attr("stroke-dasharray", d => SHAPE[kind(d)].dash);
    dpts = nodes.map(d => [x(d.top_country_share_t), y(d.top_taster_share_t), d]);
    delaunay = d3.Delaunay.from(dpts, p => p[0], p => p[1]);

    // 점 옆 라벨: 오른쪽 → 왼쪽 → 위 → 아래 자리 중 다른 라벨·점과 안 겹치는 곳, 없으면 생략
    const boxes = nodes.map(d => { const r = rOf(d), px = x(d.top_country_share_t), py = y(d.top_taster_share_t);
      return { x0: px - r - 1, x1: px + r + 1, y0: py - r - 1, y1: py + r + 1, c: d.cluster }; });      // v5-final-5 C: 흰 테두리 + 점 상자 여유 1px
    const lbl = [];
    const order = nodes.filter(d => labelled.has(d.cluster)).sort((a, b) => Math.abs(dist(b)) - Math.abs(dist(a)));
    for (const d of order) {
      const r = rOf(d), px = x(d.top_country_share_t), py = y(d.top_taster_share_t);
      measureCtx.font = `400 11px ${getComputedStyle(document.body).fontFamily}`;
      const w = measureCtx.measureText(nameOf(d)).width + 2, h = 13;
      const cands = [[px + r + 3, py, "start"], [px - r - 3, py, "end"], [px, py - r - 8, "middle"], [px, py + r + 8, "middle"]];
      for (const [lx, ly, anchor] of cands) {
        const x0 = anchor === "start" ? lx : anchor === "end" ? lx - w : lx - w / 2;
        const b = { x0, x1: x0 + w, y0: ly - h / 2, y1: ly + h / 2 };
        if (b.x0 < 0 || b.x1 > width || b.y0 < m.top - 10 || b.y1 > height - lgRows * LG_ROW - 4) continue;
        if ([...boxes.filter(o => o.c !== d.cluster), ...lbl, ...notes].some(o => o.x0 < b.x1 && b.x0 < o.x1 && o.y0 < b.y1 && b.y0 < o.y1)) continue;
        lbl.push({ ...b, lx, ly, anchor, text: nameOf(d), c: d.cluster });
        break;
      }
    }
    g.append("g").attr("class", "lbl").style("pointer-events", "none").selectAll("text").data(lbl).join("text")
      .attr("x", d => d.lx).attr("y", d => d.ly).attr("text-anchor", d => d.anchor).attr("dominant-baseline", "central")
      .attr("font-size", 11).attr("fill", "#111")
      .attr("stroke", "#fff").attr("stroke-width", 3).attr("paint-order", "stroke")
      .text(d => d.text);

    // 선택 레이어(굵은 이중 테두리) + hover 강조 레이어
    g.append("g").attr("class", "sel").style("pointer-events", "none");
    g.append("g").attr("class", "hi").style("pointer-events", "none");
    g.__x = x; g.__y = y; g.__w = width;
    // v5-final-9 D: 선택 알약이 피할 축 상자 (축 선 = 가로·세로 띠, 눈금 = 눈금 선 + 글자 상자)
    const svgR = svg.node().getBoundingClientRect(), relBox = n => { const b = n.getBoundingClientRect();
      return { x0: b.left - svgR.left, x1: b.right - svgR.left, y0: b.top - svgR.top, y1: b.bottom - svgR.top }; };
    g.__axisBoxes = g.selectAll(".axis .domain, .axis .tick").nodes().map(relBox);
    g.__boxes = boxes; g.__notes = notes; g.__top = m.top - 10; g.__bottom = height - lgRows * LG_ROW - 4;     // v5-final-8: 선택 알약 자리 찾기용
    setHighlight(highlighted, true);
    setSelected(selected, second);
  }

  // v5-final-8: 선택 = 반지름 7px 점(원래 모양·채움) + 흰 띠 3px + #111 2.5px 실선 고리, 이름표 = #111 알약·흰 글자
  //              비교 = 반지름 7px 점 + 흰 띠 + #111 2px 점선 고리, 이름표 = 흰 알약 + #111 1px 점선 테두리 (지도 알약과 같은 꼴)
  //              선택이 있으면 나머지 점·고정 이름표는 opacity 0.25 (음영·축은 그대로). 해제하면 원래대로
  const R_SEL = 7, BAND = 3, RING_GAP = R_SEL + BAND;      // 고리 안쪽 = 점 가장자리 + 흰 띠
  const isSel = k => k != null && (k === selected || k === second);
  function setSelected(c, c2) {
    selected = c; second = c2 ?? null;
    const sel = g.select("g.sel");
    sel.selectAll("*").remove();
    const any = selected != null;
    g.selectAll("g.ptg").attr("opacity", d => any && !isSel(d.cluster) ? 0.25 : null);
    g.selectAll("g.lbl text").attr("opacity", d => any && !isSel(d.c) ? 0.25 : null);
    const marks = [];
    for (const [k, sec] of [[selected, false], [second, true]]) {
      const d = k == null ? null : data.nodeById.get(k);
      if (!d) continue;
      const cx = g.__x(d.top_country_share_t), cy = g.__y(d.top_taster_share_t), sh = SHAPE[kind(d)];
      const sw = sec ? 2 : 2.5, rr = RING_GAP + sw / 2;
      const mg = sel.append("g").attr("class", "selmark").attr("transform", `translate(${cx},${cy})`);
      mg.append("circle").attr("r", R_SEL + BAND / 2).attr("fill", "#fff").attr("stroke", "#fff").attr("stroke-width", BAND);
      mg.append("path").attr("class", "selpt").attr("d", d3.symbol(sh.sym, Math.PI * R_SEL * R_SEL)())
        .attr("fill", sh.filled ? famCol(d) : "#fff").attr("stroke", sh.filled ? "#fff" : famCol(d))
        .attr("stroke-width", sh.filled ? 1 : 1.8).attr("stroke-dasharray", sh.dash);
      mg.append("circle").attr("r", rr).attr("fill", "none").attr("stroke", "#111").attr("stroke-width", sw).attr("stroke-dasharray", sec ? "4,3" : null);
      const R = rr + sw / 2;
      marks.push({ d, k, sec, cx, cy, R, b: { x0: cx - R, x1: cx + R, y0: cy - R, y1: cy + R } });
    }
    // 이름표 알약: 고정 이름표와 같은 후보(오른쪽 → 왼쪽 → 위 → 아래). 피할 것 = 다른 점·선택 표식·주석·먼저 놓인 알약
    const ov = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
    const placedP = [];
    for (const M of marks) {
      const t = sel.append("text").attr("font-size", 11).attr("font-weight", 700).attr("dominant-baseline", "central")
        .attr("fill", M.sec ? "#111" : "#fff").text(nameOf(M.d));
      const tb = t.node().getBBox(), pw = tb.width + 12, ph = tb.height + 4;
      // v5-final-9 D·D': 축 선·눈금 글자도 피함. 흐린 점(선택이 있으면 나머지 전부 0.25)은 회피 대상에서 뺌
      const obst = [...marks.map(o => o.b), ...g.__notes, ...g.__axisBoxes, ...placedP];
      const cands = [[M.cx + M.R + 3, M.cy - ph / 2], [M.cx - M.R - 3 - pw, M.cy - ph / 2], [M.cx - pw / 2, M.cy - M.R - 3 - ph], [M.cx - pw / 2, M.cy + M.R + 3]];
      let pos = null;
      for (const [x0, y0] of cands) {
        const b = { x0, x1: x0 + pw, y0, y1: y0 + ph };
        if (b.x0 < 0 || b.x1 > g.__w || b.y0 < g.__top || b.y1 > g.__bottom) continue;
        if (obst.some(o => ov(o, b))) continue;
        pos = b; break;
      }
      if (!pos) { const [x0, y0] = cands[0]; pos = { x0, x1: x0 + pw, y0, y1: y0 + ph }; console.info("V2 selection pill: no free spot for", nameOf(M.d)); }
      placedP.push(pos);
      sel.insert("rect", () => t.node()).attr("class", "selpill").attr("x", pos.x0).attr("y", pos.y0).attr("width", pw).attr("height", ph).attr("rx", ph / 2)
        .attr("fill", M.sec ? "#fff" : "#111").attr("stroke", M.sec ? "#111" : "none").attr("stroke-width", 1).attr("stroke-dasharray", M.sec ? "3,2" : null);
      t.attr("x", pos.x0 + 6).attr("y", (pos.y0 + pos.y1) / 2);
    }
    resolveLabels();
  }

  function setHighlight(c, force) {
    if (c === highlighted && !force) return;
    highlighted = c;
    const hi = g.select("g.hi");
    const d = c == null ? null : data.nodeById.get(c);
    hi.selectAll("*").remove();
    tip.hide();
    if (!d) { resolveLabels(); return; }
    const cx = g.__x(d.top_country_share_t), cy = g.__y(d.top_taster_share_t), r = rOf(d);
    if (!isSel(c)) hi.append("circle").attr("cx", cx).attr("cy", cy).attr("r", r + 2.5).attr("fill", "none").attr("stroke", "#111").attr("stroke-width", 2);
    if (!labelled.has(c) && !isSel(c)) {      // v5-final-8: 선택·비교 점은 이미 고리와 알약이 있음
      hi.append("text").attr("x", cx + r + 4).attr("y", cy).attr("dominant-baseline", "central")
        .attr("font-size", 11).attr("font-weight", 700).attr("fill", "#111")
        .attr("stroke", "#fff").attr("stroke-width", 3).attr("paint-order", "stroke").text(nameOf(d));
    }
    // 툴팁 (어느 뷰에서 hover해도 V2에 표시)
    const f = d3.format(".0%");
    const sty = data.styleOf(c);       // v5-final-5 A: 출처 문구
    tip.show(STR.v2.tip(nameOf(d), KIND_LABEL[kind(d)], d.n, d.top_country_t, f(d.top_country_share_t), d.top_taster_t, f(d.top_taster_share_t), single(d),
      sty ? STR.style.long(sty.reviewer, f(sty.share)) : null));
    const sr = svg.node().getBoundingClientRect();      // 점 오른쪽(넘치면 왼쪽), 위끝 = 점 − 20px(넘치면 아래끝 = 점 + 20px)
    tip.place(sr.left + cx, sr.top + cy, { dx: r + 8, dyDown: -20, dyUp: -20 });
    resolveLabels();
  }

  // 선택·hover 라벨이 우선: 고정 라벨 중 그것과 겹치는 것은 숨김. v5-final-8: 선택 표식(7px 점 + 고리)·알약과 겹치는 것, 선택 점 자신의 고정 라벨도 숨김
  function resolveLabels() {
    const pri = [...g.selectAll("g.sel .selpill, g.sel .selmark").nodes(), ...g.selectAll("g.hi text").nodes()].map(n => {
      const b = n.getBBox(), m = n.transform && n.transform.baseVal.length ? n.transform.baseVal[0].matrix : { e: 0, f: 0 };
      return { x: b.x + m.e, y: b.y + m.f, width: b.width, height: b.height };
    });
    g.selectAll("g.lbl text").style("display", d => isSel(d.c) ||
      pri.some(p => p.x < d.x1 && d.x0 < p.x + p.width && p.y < d.y1 && d.y0 < p.y + p.height) ? "none" : null);
  }

  // 대각선 위 / 위(같음) / 아래별 이름 종류 개수
  function counts() {
    const out = { above: {}, on: {}, below: {} };
    for (const d of nodes) {
      const side = dist(d) > 1e-9 ? "above" : dist(d) < -1e-9 ? "below" : "on";
      out[side][kind(d)] = (out[side][kind(d)] || 0) + 1;
    }
    return out;
  }

  render();
  return { setHighlight, setSelected, resize: render, counts };
}
