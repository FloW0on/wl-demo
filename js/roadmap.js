// v4 지도: 향 계열 도로(가변 폭 리본) + 확실성 구 경계 + 구 이름.
// 그리기 순서: 점(canvas) → 구 경계 → 도로 → 도로 위 단어 → 구 이름 (+ Apple 원본 라벨 레이어).
// 글자·도로 폭은 화면 픽셀 고정. 줌 배율 relK = 맞춤 화면 대비 배율.
const measure4 = document.createElement("canvas").getContext("2d");

// 경계 없는 구 문구 (툴팁·V3 공용, 화면 기준): lost_to_visible true → 다른 구에 속함 / false → τ 이상 땅이 작고 흩어짐 / 없음 → τ 이상 칸 0
function noBoundarySentence(d) {
  if (d.lost_to_visible === true) return STR.noBoundary.lostTo(d.lost_to_name);
  if (d.lost_to_visible === false) return STR.noBoundary.scattered;
  return STR.noBoundary.minority;
}

function createRoadMap(container, data, opts) {
  const el = d3.select(container);
  const S = data.shade, A = data.adapter, ROADS = data.roads, DIST = data.districts;
  const TOP = opts.top || 0;
  const canvas = el.append("canvas").style("position", "absolute").style("left", 0);
  const ctx = canvas.node().getContext("2d");
  const svg = el.append("svg").style("position", "absolute").style("left", 0);
  const gDist = svg.append("g"), gStrict = svg.append("g").style("pointer-events", "none");
  const gRoad = svg.append("g"), gRoadArrow = svg.append("g").style("pointer-events", "none"), gRoadWord = svg.append("g"), gRoadName = svg.append("g");
  const gLeader = svg.append("g"), gPill = svg.append("g").style("pointer-events", "none"), gName = svg.append("g"), gApple = svg.append("g");
  // v5-final-5 A: 출처 부제(이름 아래 회색 8.5px) · 구 호버 강조(V3 목록·V2에서 호버할 때 지도 쪽 표시)
  const gSub = svg.append("g").style("pointer-events", "none"), gHover = svg.append("g").style("pointer-events", "none");
  const gRing = svg.append("g").style("pointer-events", "none");      // v5c T3: 점 호버·고정 링
  const adapterLayers = [gDist, gStrict, gRoad, gRoadArrow, gRoadWord, gRoadName, gLeader, gPill, gName, gSub, gHover];
  const base = { x: d3.scaleLinear().domain([S.x0, S.x1]), y: d3.scaleLinear().domain([S.y0, S.y1]) };
  let width, height, dpr, transform = d3.zoomIdentity, kFit = 1;
  const qt = d3.quadtree(data.points, p => p.x, p => p.y);
  const strong = new Set(data.districtPoints.strong_ids);
  const distById = new Map(DIST.map(d => [d.cluster, d]));
  const st = { view: "adapter", color: "none", roads: true, districts: true, solo: null, hoverFam: null,
               sel: { primary: null, secondary: null }, hover: null, strict: null };

  // ---- v5 Q: 엄격화 애니메이션 (선택한 구 경계 τ 0.5 → 0.6 → 0.7) ----
  // 시간표: 0–500ms 0.5→0.6 크로스페이드 · 500–800 멈춤 · 800–1300 0.6→0.7 · 이후 0.7 유지
  const STRICT_ON = opts.strict !== false, STRICT_FREEZE = opts.strictT == null ? null : +opts.strictT;
  const TAU = data.districtTauById;
  let strictTimer = null;
  const strictActive = () => st.strict && st.view === "adapter" && st.districts;
  function strictOpacity() {
    const t = STRICT_FREEZE != null ? STRICT_FREEZE : performance.now() - st.strict.t0;
    const p1 = Math.min(Math.max(t / 500, 0), 1), p2 = Math.min(Math.max((t - 800) / 500, 0), 1);
    return { "0.5": 1 - p1, "0.6": p1 - p2, "0.7": p2 };
  }
  function strictSets(c) {
    const T = TAU.get(c);
    if (!T.__sets) T.__sets = { hit: new Set(T.in05_hit_ids), miss: new Set(T.in05_miss_ids),
                                hit6: new Set(T.taus["0.6"].hit_ids), hit7: new Set(T.taus["0.7"].hit_ids) };
    return T.__sets;
  }
  function startStrict(c) {
    if (strictTimer) { strictTimer.stop(); strictTimer = null; }
    const d = distById.get(c);
    st.strict = STRICT_ON && c != null && d && d.polygons.length && TAU.has(c) ? { c, t0: performance.now() } : null;
    if (st.strict && STRICT_FREEZE == null) strictTimer = d3.timer(el => { updateStrict(true); if (el > 1400) { strictTimer.stop(); strictTimer = null; updateStrict(true); } });
  }
  // redraw = true: 시간표 진행 중 — 점 투명도도 경계와 같은 500ms 동안 바뀌므로 점 캔버스를 다시 그림
  function updateStrict(redraw) {
    const o = strictActive() ? strictOpacity() : null;
    // v5f F4: 선택이 있으면 다른 구 경계·채움은 0.45 (선택 구는 엄격화 페이드 또는 그대로)
    const anySel = st.sel.primary != null || st.sel.secondary != null;
    gDist.selectAll("path").attr("opacity", x => o && x.d.cluster === st.strict.c ? o["0.5"]
      : anySel && x.d.cluster !== st.sel.primary && x.d.cluster !== st.sel.secondary ? 0.45 : null);
    gStrict.selectAll("path").attr("opacity", x => !o ? 0 : x.tau === "ghost" ? 1 : o[x.tau]);
    if (redraw && lastScales) drawPoints(...lastScales);
  }
  let lastScales = null;

  function layout() {
    ({ width, height } = container.getBoundingClientRect());
    height -= TOP;
    dpr = window.devicePixelRatio || 1;
    canvas.attr("width", Math.round(width * dpr)).attr("height", Math.round(height * dpr))
      .style("width", `${width}px`).style("height", `${height}px`).style("top", `${TOP}px`);
    svg.attr("width", width).attr("height", height).style("top", `${TOP}px`);
    const pad = 24, dx = S.x1 - S.x0, dy = S.y1 - S.y0;
    const k = Math.min((width - 2 * pad) / dx, (height - 2 * pad) / dy);
    const ox = (width - k * dx) / 2, oy = (height - k * dy) / 2;
    base.x.range([ox, ox + k * dx]); base.y.range([oy + k * dy, oy]);
  }
  layout();

  // ---- 점 ----
  const topReviewers = d3.rollups(data.points.filter(p => p.taster), v => v.length, p => p.taster)
    .sort((a, b) => b[1] - a[1]).slice(0, 8).map(d => d[0]);
  const reviewerColor = t => { const i = topReviewers.indexOf(t); return i >= 0 ? Palette.reviewer[i] : Palette.reviewerOther; };
  const SAME_W = 2;
  const sameReviewerColor = t => topReviewers.includes(t) ? reviewerColor(t) : "#999";
  function drawPoints(sx, sy) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const R = pointR();
    let groups = st.color === "none"
      ? [[p => !(st.districts && st.view === "adapter" && strong.has(p.id)), "#BBB", 0.3], [p => st.districts && st.view === "adapter" && strong.has(p.id), "#555", 0.7]]
      : [[() => true, null, 0.6]];
    // v5b S2: 엄격화 중 — 그 구 τ=0.5 경계 안의 점만 3단계 (다른 점은 그대로, 위치는 안 움직임)
    //   (a) 현재 단계 경계 안 + 노드 단어 0.95 / (b) 노드 단어 있지만 현재 단계 경계 밖 0.35 / (c) 노드 단어 없음 0.08
    //   투명도 = 단계 가중치(경계 크로스페이드와 같은 o5·o6·o7)로 섞음 → 같은 500ms 동안 전환
    if (strictActive()) {
      const { hit, miss, hit6, hit7 } = strictSets(st.strict.c), inC = p => hit.has(p.id) || miss.has(p.id);
      const o = strictOpacity(), IN = 0.95, OUT = 0.35;
      const alpha = (in6, in7) => o["0.5"] * IN + o["0.6"] * (in6 ? IN : OUT) + o["0.7"] * (in7 ? IN : OUT);
      const dark = st.color === "none" ? "#333" : null;
      groups = groups.map(([t, c, a]) => [p => !inC(p) && t(p), c, a]);
      groups.push([p => miss.has(p.id), st.color === "none" ? "#BBB" : null, 0.08],
                  [p => hit.has(p.id) && !hit6.has(p.id) && !hit7.has(p.id), dark, alpha(false, false)],
                  [p => hit6.has(p.id) && !hit7.has(p.id), dark, alpha(true, false)],
                  [p => hit7.has(p.id) && !hit6.has(p.id), dark, alpha(false, true)],
                  [p => hit7.has(p.id) && hit6.has(p.id), dark, alpha(true, true)]);
    }
    for (const [test, col, alpha] of groups) {
      ctx.globalAlpha = alpha;
      let last = null;
      for (const p of data.points) {
        if (!test(p)) continue;
        const px = sx(p.x), py = sy(p.y);
        if (px < -2 || py < -2 || px > width + 2 || py > height + 2) continue;
        const c = col || (st.color === "country" ? p.color : reviewerColor(p.taster));
        if (c !== last) { ctx.fillStyle = c; last = c; }
        ctx.beginPath(); ctx.arc(px, py, R, 0, 2 * Math.PI); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // ---- 도로 구조 ----
  const famOf = f => ROADS.find(R => R.family === f);
  const roadsThrough = c => ROADS.filter(R => R.branches.some(b => b.from === c || b.to === c)).map(R => R.family);
  const widthOf = s => s == null ? 2 : 2 + (Math.min(Math.max(s, 1), 3) - 1) / 2 * 12;     // strength [1,3] → [2,14]px
  // 조각(연결 요소)
  const pieces = {};
  ROADS.forEach(R => {
    const par = new Map();
    const fd = x => { while (par.get(x) !== x) x = par.get(x); return x; };
    R.branches.forEach(b => { [b.from, b.to].forEach(c => { if (!par.has(c)) par.set(c, c); }); par.set(fd(b.from), fd(b.to)); });
    pieces[R.family] = d3.groups(R.branches, b => fd(b.from)).map(d => d[1]);
  });
  const famVisible = f => st.solo == null || st.solo === f;
  const famFocus = () => st.hoverFam || (st.sel.primary != null ? new Set([...roadsThrough(st.sel.primary), ...roadsThrough(st.sel.secondary)]) : null);

  const lineCR = d3.line().curve(d3.curveCatmullRom.alpha(0.5));
  function ribbon(P) {          // P: [{x,y,w}] 화면 좌표 → 닫힌 리본 path
    const L = [], R = [];
    P.forEach((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      L.push([p.x + nx * p.w / 2, p.y + ny * p.w / 2]); R.push([p.x - nx * p.w / 2, p.y - ny * p.w / 2]);
    });
    return lineCR(L) + "L" + lineCR(R.reverse()).slice(1) + "Z";
  }

  let lastPlacement = { total: 0, shown: 0, hidden: 0, forced: [], moved: 0, words: 0, wordsTotal: 0, names: 0 };
  const relK = () => transform.k / kFit;
  // v5c T2: 점 반지름(화면 px) = 1.2 × min(√k, 3) — 확대하면 조금 커지되 점 사이가 더 빨리 벌어져 겹침이 풀림
  const pointR = () => 1.2 * Math.min(Math.sqrt(relK()), 3);
  const nm = c => A.byId.get(c).node_word || STR.detail.noName;
  const noBoundaryText = c => { const d = distById.get(c); if (!d || d.polygons.length) return null;
    if (d.fallback) return STR.noBoundary.fallback;
    return noBoundarySentence(d); };

  function draw() {
    const sx = transform.rescaleX(base.x), sy = transform.rescaleY(base.y);
    lastScales = [sx, sy];
    drawRing();
    drawPoints(sx, sy);
    const adapter = st.view === "adapter";
    const P = c => { const n = A.byId.get(c); return [sx(n.cx), sy(n.cy)]; };
    const sel = [st.sel.primary, st.sel.secondary];

    // 구 경계
    const geo = d3.line().curve(d3.curveBasisClosed);     // 데이터는 그대로, 그릴 때만 부드럽게
    const FILL0 = 0.03, FILL_SEL = Math.min(FILL0 * 1.8, 0.25);
    const polys = !adapter || !st.districts ? [] : DIST.flatMap(d => d.polygons.map((p, i) => ({ d, i, p })));
    gDist.selectAll("path").data(polys, x => `${x.d.cluster}-${x.i}`).join("path")
      .attr("d", x => geo(x.p.map(([px, py]) => [sx(px), sy(py)])))
      .attr("fill", "#000").attr("fill-opacity", x => !sel.includes(x.d.cluster) ? FILL0
        : strictActive() && x.d.cluster === st.strict.c ? 0 : FILL_SEL)      // v5g F5: 선택 구 채움 진하게(엄격화 중엔 유령선이 채움)
      .attr("stroke", x => sel.includes(x.d.cluster) ? "#111" : "#444")
      // v5f F4: 주 선택 #111 2.5 · 비교(두 번째) #111 2 점선 · 나머지 #444 1.2
      .attr("stroke-width", x => x.d.cluster === st.sel.primary ? 2.5 : x.d.cluster === st.sel.secondary ? 2 : 1.2)
      .attr("stroke-dasharray", x => x.d.cluster === st.sel.secondary ? "6,3" : null)
      .style("cursor", "pointer")
      .on("click", (ev, x) => { ev.stopPropagation(); opts.onClick && opts.onClick(x.d.cluster, ev, null); })
      .on("mouseenter", (ev, x) => opts.onHover && opts.onHover(x.d.cluster))
      .on("mouseleave", () => opts.onHover && opts.onHover(null));
    // v5 Q: 엄격화 경계 τ 0.6 / 0.7 (τ 0.5는 위 gDist 경로의 투명도로 페이드)
    // v5b S1: 원래 경계(τ 0.5) 유령선 — 회색 점선, 엄격화 중·후 계속
    const strictPolys = !strictActive() ? [] : [
      ...distById.get(st.strict.c).polygons.map((p, i) => ({ tau: "ghost", i, p })),
      ...["0.6", "0.7"].flatMap(tau => TAU.get(st.strict.c).taus[tau].polygons.map((p, i) => ({ tau, i, p })))];
    gStrict.selectAll("path").data(strictPolys, x => `${x.tau}-${x.i}`).join("path")
      .attr("d", x => geo(x.p.map(([px, py]) => [sx(px), sy(py)])))
      // v5g F5: 유령선 #444 1.5 점선 + 선택 구 τ0.5 채움(진하게) / 엄격화 실선은 기본 채움
      .attr("fill", "#000").attr("fill-opacity", x => x.tau === "ghost" ? FILL_SEL : FILL0)
      .attr("stroke", x => x.tau === "ghost" ? "#444" : "#111").attr("stroke-width", x => x.tau === "ghost" ? 1.5 : 2.5)
      .attr("stroke-dasharray", x => x.tau === "ghost" ? "4,3" : null);
    updateStrict();

    // 도로 (리본 / 약한 구간 점선 / 같은 리뷰어 흰 점선)
    const focus = famFocus();
    const famOpacity = f => focus ? (focus.has(f) ? 1 : 0.25) : 1;
    const segs = [];
    if (adapter && st.roads) ROADS.forEach(R => {
      if (!famVisible(R.family)) return;
      R.branches.forEach((b, bi) => {
        const pts = b.samples.map(s => ({ x: sx(s.x), y: sy(s.y), w: s.weak ? 2 : widthOf(s.strength), weak: !!s.weak }));
        // 약한/강한 샘플 연속 구간으로 나눔 (경계 샘플은 양쪽에 포함)
        let run = [pts[0]];
        const flush = () => { if (run.length >= 2) segs.push({ R, b, id: `${R.family}-${bi}-${segs.length}`, pts: run, weak: run[0].weak && run[run.length - 1].weak }); };
        for (let i = 1; i < pts.length; i++) {
          if (pts[i].weak !== pts[i - 1].weak) { run.push(pts[i]); flush(); run = [pts[i]]; } else run.push(pts[i]);
        }
        flush();
      });
    });
    const roadG = gRoad.selectAll("g.seg").data(segs, d => d.id).join(enter => {
      const g = enter.append("g").attr("class", "seg").style("cursor", "pointer");
      g.append("path").attr("class", "body"); g.append("path").attr("class", "samecase"); g.append("path").attr("class", "same"); g.append("title");
      return g;
    });
    roadG.attr("opacity", d => famOpacity(d.R.family))
      .on("mouseenter", (ev, d) => { st.hoverFam = new Set([d.R.family]); draw(); })
      .on("mouseleave", () => { st.hoverFam = null; draw(); });      // v5-final-3 1: 도로 클릭은 지도 클릭 규칙으로 (막지 않음)
    roadG.select("path.body")
      .attr("d", d => d.weak ? lineCR(d.pts.map(p => [p.x, p.y])) : ribbon(d.pts))
      .attr("fill", d => d.weak ? "none" : Palette.family[d.R.family]).attr("fill-opacity", 0.85)
      .attr("stroke", d => d.weak ? Palette.family[d.R.family] : "#fff")
      .attr("stroke-width", d => d.weak ? 2 : 3).attr("paint-order", "stroke")
      .attr("stroke-dasharray", d => d.weak ? "4,3" : null);
    // v5b S3 / v5c T1: 같은 리뷰어 중앙선은 점 색 = 리뷰어일 때만. 두 겹: 아래 흰 실선(점선 굵기 + 2.5, 0.95) + 위 리뷰어 색 점선(2, 5 3, round)
    const sameD = d => st.color === "reviewer" && d.b.same_reviewer && !d.weak ? lineCR(d.pts.map(p => [p.x, p.y])) : null;
    roadG.select("path.samecase").attr("d", sameD)
      .attr("fill", "none").attr("stroke", "#fff").attr("stroke-width", SAME_W + 2.5).attr("stroke-opacity", 0.95).attr("stroke-linecap", "round");
    roadG.select("path.same").attr("d", sameD)
      .attr("fill", "none").attr("stroke", d => sameReviewerColor(d.b.same_reviewer)).attr("stroke-width", SAME_W)
      .attr("stroke-dasharray", "5,3").attr("stroke-linecap", "round");
    roadG.select("title").text(d => `${Palette.familyLabel[d.R.family]}: ${nm(d.b.from)} – ${nm(d.b.to)}` +
      `\n${STR.road.support(d3.format(".0%")(d.b.from_support), d3.format(".0%")(d.b.to_support))}` +
      `\n${STR.road.top(d.b.from_top_term, d.b.to_top_term, !d.b.term_change)}` +
      (d.b.same_reviewer ? `\n${STR.road.same(d.b.same_reviewer)}` : "") + (d.weak ? `\n${STR.road.weak}` : ""));

    // ---- 이름·단어 배치 공용 ----
    const font = getComputedStyle(document.body).fontFamily;
    const cr = container.getBoundingClientRect();
    const obstacles = (opts.avoid || []).flatMap(q => [...container.querySelectorAll(q)])
      .filter(e => e.offsetParent !== null && getComputedStyle(e).display !== "none")
      .map(e => { const r = e.getBoundingClientRect();
        // v5d U2: 접힌 범례는 펼쳤을 때 크기(왼쪽 아래 기준)로 — 접기/펼치기로 라벨 배치가 바뀌지 않게
        const w = e.dataset.fullW ? +e.dataset.fullW : r.width, h = e.dataset.fullH ? +e.dataset.fullH : r.height;
        return { x0: r.left - cr.left, x1: r.left - cr.left + w, y0: r.bottom - cr.top - TOP - h, y1: r.bottom - cr.top - TOP }; });
    const hit = (b, l) => l.some(o => o.x0 < b.x1 && b.x0 < o.x1 && o.y0 < b.y1 && b.y0 < o.y1);
    const k = relK();

    // 구 이름 (우선순위: 품종·장소 > 표기 > 묘사어 > 대체; 경계 없는 구는 #777 기울임)
    const SUB_PX = 8.5, SUB_GAP = 3;          // v5-final-5 A: 부제 글자 크기 · 이름 상자와의 간격(선택 알약 아래로 내려오게)
    const TIER = { variety: 0, place: 0, designation: 1, descriptor: 2, fallback: 3 };
    const STY = { variety: [700, false], place: [700, true], designation: [700, false, true], descriptor: [400, false], fallback: [400, false] };
    const SIZE = { 1: 12, 2: 14, 3: 17 };
    const names = !adapter ? [] : A.nodes.filter(n => n.node_word).map(n => {
      const kind = Palette.kindOf(n), d = distById.get(n.cluster), bounded = d && d.polygons.length > 0;
      return { n, kind, bounded, size: SIZE[n.size_level], weight: STY[kind][0], italic: STY[kind][1] || !bounded, sc: !!STY[kind][2],
               fill: kind === "fallback" ? "#999" : bounded ? "#222" : "#777" };
    }).sort((a, b) => (TIER[a.kind] + (a.bounded ? 0 : 0.5)) - (TIER[b.kind] + (b.bounded ? 0 : 0.5)) || b.n.n - a.n.n);
    const placed = [...obstacles], shown = [], forced = [];
    const subBoxes = [];      // v5-final-5 A: 부제 상자 — 이름은 피하고, 도로 이름은 무시(도로 이름이 이기면 그 부제를 뺌)
    for (const L of names) {
      const [x, y] = P(L.n.cluster);
      if (x < -20 || y < -20 || x > width + 20 || y > height + 20) continue;
      measure4.font = `${L.italic ? "italic " : ""}${L.sc ? "small-caps " : ""}${L.weight} ${L.size}px ${font}`;
      const w = measure4.measureText(L.n.node_word).width + 2, h = L.size * 1.1;
      // v5-final-5 A: 출처 부제가 있으면 이름 + 부제를 한 묶음 상자로 먼저 찾고, 자리가 없으면 이름만(부제 생략)
      const sty = data.styleOf(L.n.cluster);
      let sw = 0;
      if (sty) { measure4.font = `400 ${SUB_PX}px ${font}`; sw = measure4.measureText(STR.style.sub(sty.surname)).width + 2; }
      const radii = k >= 3 ? [0] : (TIER[L.kind] >= 2 ? [0, 10, 20, 30, 40] : [0, 10, 20]);
      const ring = r => { if (!r) return [[0, 0]]; const q = r / Math.SQRT2; return [[0, -r], [0, r], [-r, 0], [r, 0], [-q, -q], [q, -q], [-q, q], [q, q]]; };
      let ok = null;
      const subBox = (cx, cy) => ({ x0: cx - sw / 2, x1: cx + sw / 2, y0: cy + h / 2 + SUB_GAP, y1: cy + h / 2 + SUB_GAP + SUB_PX * 1.15 });
      for (const withSub of sty ? [true, false] : [false]) {
        for (const [dx, dy] of radii.flatMap(ring)) {
          const cx = x + dx, cy = y + dy, b = { x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 };
          const bs = withSub ? subBox(cx, cy) : null;
          if (b.x0 < 2 || b.x1 > width - 2 || b.y0 < 2 || b.y1 > height - 2) continue;
          if (bs && (bs.x0 < 2 || bs.x1 > width - 2 || bs.y1 > height - 2)) continue;
          if (!hit(b, placed) && !hit(b, subBoxes) && !(bs && (hit(bs, placed) || hit(bs, subBoxes)))) { ok = { b, bs, cx, cy, d: Math.hypot(dx, dy) }; break; }
        }
        if (ok) break;
      }
      if (!ok) { ok = { b: { x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 }, bs: null, cx: x, cy: y, d: 0 }; forced.push(L.n.node_word); }
      placed.push(ok.b);
      if (ok.bs) subBoxes.push(ok.bs);
      shown.push({ ...L, x: ok.cx, y: ok.cy, ax: x, ay: y, leader: ok.d >= 6,
                   sub: ok.bs ? { text: STR.style.sub(sty.surname), y: (ok.bs.y0 + ok.bs.y1) / 2, b: ok.bs } : null, subWanted: !!sty });
    }
    const anySel = st.sel.primary != null || st.sel.secondary != null;
    const dimName = c => anySel && !sel.includes(c) ? 0.45 : null;          // v5f F4: 다른 구 라벨 흐리게 (배치는 그대로)
    gLeader.selectAll("line").data(shown.filter(d => d.leader), d => d.n.cluster).join("line")
      .attr("x1", d => d.ax).attr("y1", d => d.ay).attr("x2", d => d.x).attr("y2", d => d.y).attr("stroke", "#888").attr("stroke-width", 0.7)
      .attr("opacity", d => dimName(d.n.cluster));
    gName.selectAll("text").data([...shown].reverse(), d => d.n.cluster).join("text")
      .attr("x", d => d.x).attr("y", d => d.y).attr("text-anchor", "middle").attr("dominant-baseline", "central")
      .attr("font-size", d => d.size).attr("font-weight", d => d.weight).attr("font-style", d => d.italic ? "italic" : null)
      .attr("font-variant", d => d.sc ? "small-caps" : null)
      // v5f F4: 밑줄 대신 알약 — 주 선택은 흰 글자(테두리는 알약과 같은 #222), 비교는 #222 글자
      .attr("fill", d => d.n.cluster === st.sel.primary ? "#fff" : d.n.cluster === st.sel.secondary ? "#222" : d.fill)
      .attr("stroke", d => d.n.cluster === st.sel.primary ? "#222" : "#fff").attr("stroke-width", 3).attr("paint-order", "stroke").attr("stroke-linejoin", "round")
      .attr("text-decoration", null).attr("opacity", d => dimName(d.n.cluster))
      .style("cursor", "pointer")
      .on("click", (ev, d) => { ev.stopPropagation(); opts.onClick && opts.onClick(d.n.cluster, ev, null); })
      .on("mouseenter", (ev, d) => opts.onHover && opts.onHover(d.n.cluster))
      .on("mouseleave", () => opts.onHover && opts.onHover(null))
      .text(d => d.n.node_word).order()
      .selectAll("title").data(d => [d]).join("title").text(d => noBoundaryText(d.n.cluster) || STR.noBoundary.hasArea(d.n.node_word));
    // v5f F4: 선택 구 이름 알약 — 배치가 끝난 글자 위치(getBBox)에 그리기만 함. rx = 높이/2, 좌우 6px, 위아래 2px
    const pills = [];
    gName.selectAll("text").filter(d => sel.includes(d.n.cluster)).each(function (d) {
      const b = this.getBBox(), h = b.height + 4;
      pills.push({ c: d.n.cluster, x: b.x - 6, y: b.y - 2, w: b.width + 12, h, second: d.n.cluster === st.sel.secondary });
    });
    gPill.selectAll("rect").data(pills, d => d.c).join("rect")
      .attr("x", d => d.x).attr("y", d => d.y).attr("width", d => d.w).attr("height", d => d.h).attr("rx", d => d.h / 2)
      .attr("fill", d => d.second ? "#fff" : "#222").attr("stroke", d => d.second ? "#222" : "none")
      .attr("stroke-width", 1.5).attr("stroke-dasharray", d => d.second ? "3,2" : null);

    // 도로 위 단어: 리본 중심선을 따라 textPath (흰 9px 600). 구간마다 대표 단어(양 끝이 다르면 "a → b").
    // 리본 폭 ≥ 글자 높이 + 2px인 연속 구간의 길이가 글자 폭보다 길 때만. 경로는 왼쪽→오른쪽 방향으로.
    const WORD_MIN_W = 9 + 2;
    const words = [];
    if (adapter && st.roads) ROADS.forEach(R => {
      if (!famVisible(R.family)) return;
      R.branches.forEach((b, bi) => {
        let pts = b.samples.map(s => ({ x: sx(s.x), y: sy(s.y), w: s.weak ? 2 : widthOf(s.strength) }));
        // 가장 긴 "넓은" 연속 구간
        let best = [], cur = [];
        pts.forEach(p => { if (p.w >= WORD_MIN_W) cur.push(p); else { if (cur.length > best.length) best = cur; cur = []; } });
        if (cur.length > best.length) best = cur;
        const flip = best[0] && best[0].x > best[best.length - 1].x;      // 글자 경로는 왼쪽→오른쪽
        // v5 P: 글자는 읽기 방향 그대로, 화살표 글리프만 데이터 방향(진한 쪽). 방향 없음은 "–"
        let text;
        if (b.from_top_term === b.to_top_term) text = b.from_top_term;
        else {
          const [lt, rt, rc] = flip ? [b.to_top_term, b.from_top_term, b.from] : [b.from_top_term, b.to_top_term, b.to];
          text = `${lt} ${b.dir === "none" ? "–" : b.dir_to === rc ? "→" : "←"} ${rt}`;
        }
        const len = d3.sum(d3.pairs(best), ([p, q]) => Math.hypot(q.x - p.x, q.y - p.y));
        measure4.font = `600 9px ${font}`;
        const tw = measure4.measureText(text).width + text.length * 0.5;
        const wpts = flip ? [...best].reverse() : best;
        // 글자 중심(경로 길이 50%) — 화살표가 글자 위에 겹치지 않게
        let mid = null;
        if (wpts.length >= 2) { let acc = 0; for (const [p, q] of d3.pairs(wpts)) { const l = Math.hypot(q.x - p.x, q.y - p.y);
          if (acc + l >= len / 2) { const t = (len / 2 - acc) / (l || 1); mid = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }; break; } acc += l; } }
        words.push({ id: `${R.family}-${bi}`, R, b, text, tw, mid, ok: best.length >= 2 && len > tw + 4, pts: wpts });
      });
    });

    // v5 P: 노면 화살표 "›" — 진한 쪽을 향함, 리본 폭 ≥ 6px인 곳만, 경로 길이 60px 간격. 방향 없음·삭제 구간은 없음
    const ARROW_GAP = 60, ARROW_MIN_W = 6, arrows = [];
    if (adapter && st.roads) ROADS.forEach(R => {
      if (!famVisible(R.family)) return;
      R.branches.forEach((b, bi) => {
        if (b.dir === "none" || b.dir == null) return;
        const pts = b.samples.map(s => ({ x: sx(s.x), y: sy(s.y), w: s.weak ? 2 : widthOf(s.strength) }));
        const sign = b.dir === "forward" ? 1 : -1;                 // forward: from → to 가 진해지는 방향
        const W = words.find(w => w.id === `${R.family}-${bi}`);
        const avoid = W && W.ok && W.mid ? { ...W.mid, r: W.tw / 2 + 8 } : null;
        let acc = 0, next = ARROW_GAP / 2;
        for (const [p, q] of d3.pairs(pts)) {
          const l = Math.hypot(q.x - p.x, q.y - p.y);
          while (l > 0 && next <= acc + l) {
            const t = (next - acc) / l, x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t, w = p.w + (q.w - p.w) * t;
            next += ARROW_GAP;
            if (w < ARROW_MIN_W || x < 0 || y < 0 || x > width || y > height) continue;
            if (avoid && Math.hypot(x - avoid.x, y - avoid.y) < avoid.r) continue;
            const ang = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI + (sign > 0 ? 0 : 180);
            arrows.push({ id: `${R.family}-${bi}-${arrows.length}`, R, b, x, y, ang, size: Math.min(13, Math.max(9, w)) });
          }
          acc += l;
        }
      });
    });
    // 쉐브론 "›"를 글리프 대신 선으로 그림: 글리프는 1×에서 4px 정도라 잘 안 보였음. 크기 = 리본 폭에 비례
    gRoadArrow.selectAll("path").data(arrows, d => d.id).join("path")
      .attr("transform", d => `translate(${d.x},${d.y}) rotate(${d.ang})`)
      .attr("d", d => { const b = Math.min(Math.max(d.size * 0.32, 2.4), 4.5), a = b * 0.8; return `M${-a},${-b}L${a},0L${-a},${b}`; })
      .attr("fill", "none").attr("stroke", "#fff").attr("stroke-width", 1.7).attr("stroke-linecap", "round").attr("stroke-linejoin", "round")
      .attr("opacity", d => famOpacity(d.R.family));
    const WL = words.filter(w => w.ok);
    gRoadWord.selectAll("path").data(WL, d => d.id).join("path")
      .attr("id", d => `rw-${d.id}`).attr("d", d => lineCR(d.pts.map(p => [p.x, p.y]))).attr("fill", "none").attr("stroke", "none");
    gRoadWord.selectAll("text").data(WL, d => d.id).join(enter => { const t = enter.append("text"); t.append("textPath"); return t; })
      .attr("font-size", 9).attr("font-weight", 600).attr("letter-spacing", "0.5px").attr("fill", "#fff")
      .attr("dominant-baseline", "central").attr("opacity", d => famOpacity(d.R.family)).style("pointer-events", "none")
      .select("textPath").attr("href", d => `#rw-${d.id}`).attr("startOffset", "50%").attr("text-anchor", "middle").text(d => d.text);

    // 도로 이름: 조각마다 가장 굵은 지점 옆
    const RN = [];
    if (adapter && st.roads) ROADS.forEach(R => {
      if (!famVisible(R.family)) return;
      pieces[R.family].forEach((pc, pi) => {
        let best = null;
        pc.forEach(b => b.samples.forEach((s, i) => {
          if (s.weak || s.strength == null) return;
          if (!best || s.strength > best.s.strength) best = { s, b, i };
        }));
        if (!best) return;
        const x = sx(best.s.x), y = sy(best.s.y), wpx = widthOf(best.s.strength);
        const text = Palette.familyLabel[R.family];
        measure4.font = `600 11px ${font}`;
        const w = measure4.measureText(text).width + 4, h = 13;
        // v5-final-5 A: 먼저 부제도 피하는 자리, 없으면 부제를 무시한 자리(그 부제는 아래에서 생략) — 도로 이름 수는 부제 전과 같은 규칙
        rn: for (const avoidSub of [true, false]) for (const [ox, oy] of [[0, -(wpx / 2 + 9)], [0, wpx / 2 + 9], [w / 2 + wpx / 2 + 4, 0], [-(w / 2 + wpx / 2 + 4), 0]]) {
          const b = { x0: x + ox - w / 2, x1: x + ox + w / 2, y0: y + oy - h / 2, y1: y + oy + h / 2 };
          if (b.x0 < 0 || b.x1 > width || b.y0 < 0 || b.y1 > height || (k < 2 && (hit(b, placed) || (avoidSub && hit(b, subBoxes))))) continue;
          placed.push(b); RN.push({ id: `${R.family}-${pi}`, R, text, x: x + ox, y: y + oy, b }); break rn;
        }
      });
    });
    gRoadName.selectAll("text").data(RN, d => d.id).join("text")
      .attr("x", d => d.x).attr("y", d => d.y).attr("text-anchor", "middle").attr("dominant-baseline", "central")
      .attr("font-size", 11).attr("font-weight", 600).attr("fill", d => Palette.familyDark[d.R.family]).attr("opacity", d => famOpacity(d.R.family))
      .attr("stroke", "#fff").attr("stroke-width", 3).attr("paint-order", "stroke").text(d => d.text);

    // v5-final-5 A: 출처 부제 — 도로 이름과 겹치면 생략. 이름과 같은 흐림(선택 중 다른 구 0.45), 선택 알약 아래에도 그대로 회색
    for (const d of shown) if (d.sub && hit(d.sub.b, RN.map(r => r.b))) d.sub = null;
    gSub.selectAll("text").data(shown.filter(d => d.sub), d => d.n.cluster).join("text")
      .attr("x", d => d.x).attr("y", d => d.sub.y).attr("text-anchor", "middle").attr("dominant-baseline", "central")
      .attr("font-size", SUB_PX).attr("font-weight", 400).attr("fill", "#777")
      .attr("stroke", "#fff").attr("stroke-width", 2.5).attr("paint-order", "stroke").attr("stroke-linejoin", "round")
      .attr("opacity", d => dimName(d.n.cluster)).style("pointer-events", "none").text(d => d.sub.text);   // setView가 층의 pointer-events를 되돌리므로 요소에 직접
    drawHover();

    // Apple 원본 라벨
    const AL = [];
    if (!adapter) {
      const placedA = [...obstacles];
      measure4.font = `400 11px ${font}`;
      for (const n of [...A.nodes].sort((a, b) => b.n - a.n)) {
        const [x, y] = P(n.cluster);
        const w = measure4.measureText(n.apple_label).width + 4, h = 12.6;
        for (const dy of [0, -h, h]) {
          const cx = Math.min(Math.max(x, 2 + w / 2), width - 2 - w / 2), cy = y + dy;
          const b = { x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 };
          if (x < 0 || x > width || y < 0 || y > height || hit(b, placedA)) continue;
          placedA.push(b); AL.push({ n, x: cx, y: cy }); break;
        }
      }
    }
    gApple.selectAll("text").data(AL, d => d.n.cluster).join("text")
      .attr("x", d => d.x).attr("y", d => d.y).attr("text-anchor", "middle").attr("dominant-baseline", "central")
      .attr("font-size", 11).attr("fill", "#111").attr("stroke", "#fff").attr("stroke-width", 3).attr("paint-order", "stroke")
      .style("cursor", "pointer").on("click", (ev, d) => { ev.stopPropagation(); opts.onClick && opts.onClick(d.n.cluster, ev, null); })
      .text(d => d.n.apple_label);

    const appleHidden = adapter ? null : A.nodes.length - AL.length;
    lastPlacement = { subs: shown.filter(d => d.sub).length, subsWanted: shown.filter(d => d.subWanted).length, appleHidden, total: names.length, shown: shown.length, hidden: names.length - shown.length, forced,
                      moved: shown.filter(d => d.leader).length, words: WL.length, wordsTotal: words.length, names: RN.length, apple: AL.length, k,
                      arrows: arrows.length };
  }

  // v5-final-5 B·C: 구 호버 강조 — 경계는 #111 2px 윤곽, 이름은 둥근 테두리(경계 없는 구도 보이게). 배치는 건드리지 않음
  function drawHover() {
    const c = st.view === "adapter" ? st.hover : null;
    const sx = transform.rescaleX(base.x), sy = transform.rescaleY(base.y);
    const geo = d3.line().curve(d3.curveBasisClosed);
    const d = c == null || !st.districts ? null : distById.get(c);
    gHover.selectAll("path").data(d ? d.polygons : []).join("path")
      .attr("d", p => geo(p.map(([px, py]) => [sx(px), sy(py)]))).attr("fill", "none").attr("stroke", "#111").attr("stroke-width", 2).style("pointer-events", "none");
    const boxes = [];
    if (c != null) gName.selectAll("text").filter(x => x.n.cluster === c).each(function () { boxes.push(this.getBBox()); });
    gHover.selectAll("rect").data(boxes).join("rect")
      .attr("x", b => b.x - 4).attr("y", b => b.y - 1).attr("width", b => b.width + 8).attr("height", b => b.height + 2)
      .attr("rx", b => (b.height + 2) / 2).attr("fill", "none").attr("stroke", "#111").attr("stroke-width", 1.2).style("pointer-events", "none");
  }

  // 배경 클릭: 영역 선택(음영 격자 node_id) + 반경 6px 점
  function nodeAt(mx, my) {
    const sx = transform.rescaleX(base.x), sy = transform.rescaleY(base.y);
    const x = sx.invert(mx), y = sy.invert(my);
    const q = Math.floor((x - S.x0) / (S.x1 - S.x0) * S.nx), r = Math.floor((y - S.y0) / (S.y1 - S.y0) * S.ny);
    if (q < 0 || r < 0 || q >= S.nx || r >= S.ny) return null;
    const c = S.node_id[r][q];
    return c >= 0 ? c : null;
  }
  function pointAt(mx, my, rpx) {
    const sx = transform.rescaleX(base.x), sy = transform.rescaleY(base.y);
    const p = qt.find(sx.invert(mx), sy.invert(my));
    return p && Math.hypot(sx(p.x) - mx, sy(p.y) - my) <= rpx ? { p, x: sx(p.x), y: sy(p.y) } : null;
  }
  // 호버 반경: max(6px, r+3)
  const hitR = () => Math.max(6, pointR() + 3);
  // v5-final-3 1: 지도 클릭 — 그려진 구 경계 다각형(곡선 처리 후 경로) 안이면 그 구 선택, 밖(빈 배경·점·도로 위 포함)이면 해제.
  //   경계 경로 위 클릭은 경로 처리기가 먼저 받음. 여기서는 도로 등 다른 요소를 거쳐 올라온 클릭도 같은 규칙으로(맨 위 경로 우선).
  //   Apple 원본·Name areas 끔 = 경로 없음 → 항상 해제. Shift+빈 곳 = 두 선택 모두 해제(main.js select)
  function districtAtScreen(mx, my) {
    const pt = new DOMPoint(mx, my), paths = gDist.selectAll("path").nodes().reverse();
    for (const p of paths) if (p.isPointInFill(pt)) return p.__data__.d.cluster;
    return null;
  }
  svg.on("click.select", ev => { const [mx, my] = d3.pointer(ev); opts.onClick && opts.onClick(districtAtScreen(mx, my), ev, null); });
  // 점이 어느 구 τ=0.5 경계 안인지 (경계 다각형 원본 기준)
  function districtAt(p) {
    for (const d of DIST) if (d.polygons.some(poly => d3.polygonContains(poly, [p.x, p.y]))) return d;
    return null;
  }
  // 엄격화 중 선택 구 안의 점: 현재 단계 기준 a/b/c (그 구 τ=0.5 경계 밖이면 null)
  function strictStage(p) {
    if (!strictActive()) return null;
    const { hit, miss, hit6, hit7 } = strictSets(st.strict.c);
    if (!hit.has(p.id) && !miss.has(p.id)) return null;
    const o = strictOpacity(), stage = o["0.7"] >= 0.5 ? "0.7" : o["0.6"] >= 0.5 ? "0.6" : "0.5";
    if (miss.has(p.id)) return { stage, cls: "c", c: st.strict.c };
    const inNow = stage === "0.5" ? true : stage === "0.6" ? hit6.has(p.id) : hit7.has(p.id);
    return { stage, cls: inNow ? "a" : "b", c: st.strict.c };
  }
  let ring = null;
  function drawRing() {
    const sx = transform.rescaleX(base.x), sy = transform.rescaleY(base.y);
    const r = pointR();
    const col = p => st.color === "country" ? p.color : st.color === "reviewer" ? reviewerColor(p.taster) : "#222";
    // v5f F4: 흰 링 → 검은 링 → 점 자체(r×1.8, 진한 색)를 맨 위에
    const layers = ring ? [{ k: "w", p: ring }, { k: "b", p: ring }, { k: "dot", p: ring }] : [];
    gRing.selectAll("circle").data(layers, d => d.k).join("circle")
      .attr("cx", d => sx(d.p.x)).attr("cy", d => sy(d.p.y)).attr("r", d => d.k === "dot" ? r * 1.3 : r + 4)      // v5g F6: 링과 점 사이 흰 틈
      .attr("fill", d => d.k === "dot" ? col(d.p) : "none")
      .attr("stroke", d => d.k === "w" ? "#fff" : d.k === "b" ? "#000" : "none")
      .attr("stroke-width", d => d.k === "w" ? 3 : 1.5);
  }

  let viewInited = false;
  function setView(v) {
    // v4 3단계 버그 수정: URL view=apple로 시작하면 첫 호출인데도 기본값(adapter)과 달라 페이드(0→1)를 탔고,
    // 전환이 끝나기 전에는 Apple 라벨이 투명했음 → 첫 호출은 값과 상관없이 즉시 적용
    const first = !viewInited;
    viewInited = true;
    st.view = v;
    draw();
    const on = v === "adapter";
    if (first) {                         // 처음 호출: 페이드 없이 바로
      adapterLayers.forEach(g => g.style("opacity", on ? 1 : 0).style("pointer-events", on ? null : "none"));
      gApple.style("opacity", on ? 0 : 1);
      return;
    }
    adapterLayers.forEach(g => g.interrupt().style("opacity", on ? 0 : 1).transition().duration(300).style("opacity", on ? 1 : 0)
      .style("pointer-events", on ? null : "none"));
    gApple.interrupt().style("opacity", on ? 1 : 0).transition().duration(300).style("opacity", on ? 0 : 1);
  }

  return {
    svg, base, top: TOP,
    get width() { return width; }, get height() { return height; },
    setTransform(t) { transform = t; draw(); }, setFitK(k) { kFit = k; }, relK,
    resize() { layout(); draw(); }, draw,
    setView, setColor(c) { st.color = c; draw(); },
    setRoads(on) { st.roads = on; draw(); }, setDistricts(on) { st.districts = on; draw(); },
    setSolo(f) { st.solo = st.solo === f ? null : f; draw(); return st.solo; },
    setSelection(s) { if (s.primary !== st.sel.primary) startStrict(s.primary); st.sel = s; draw(); },
    setHover(c) { if (st.hover === c) return; st.hover = c; drawHover(); },
    placement: () => lastPlacement, roadsThrough, noBoundaryText, topReviewers, reviewerColor,
    strictOn: () => !!strictActive(),
    pointR, hitR, districtAt, strictStage,
    pointAt: (mx, my, r) => pointAt(mx, my, r),
    screenOf: p => ({ x: transform.rescaleX(base.x)(p.x), y: transform.rescaleY(base.y)(p.y) }),
    setRing(p) { ring = p; drawRing(); },
    get view() { return st.view; },
  };
}
