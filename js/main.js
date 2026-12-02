// v4: 향 계열 도로 + 확실성 구 지도 1개(라벨: 어댑터 | Apple 원본) + 오른쪽 열(V2, V3·V4).
// URL 파라미터: select, compare, view=apple, color=country|reviewer, zoom=x,y,k, family=<계열>(단독 표시), hoverfam=<계열>,
//              roads=0, districts=0,
//              demoZoom=<k>&zoomAt=<cluster>, hover, debug=1, clicktest=1, legend=0, strict=0, strictT=<ms>
(async function () {
  const params = new URLSearchParams(location.search);
  const status = document.getElementById("status");
  if (params.get("debug")) document.body.classList.add("debug");
  const data = await Data.load();
  const A = data.adapter;
  const TOP = 44;
  const mapEl = document.getElementById("map");

  let hovered = null, selected = null, second = null;
  let hoverPt = null;          // v5c T3: 호버 중인 점 (zoom 핸들러가 초기화 중에도 읽으므로 맨 위). v5e U2: 고정 기능 삭제
  const onHover = c => { if (c === hovered) return; hovered = c; sub.setHover(c); v2.setHighlight(c); report(); };

  const sub = createRoadMap(mapEl, data, {
    top: TOP, avoid: [".lines-legend"], onHover,
    strict: params.get("strict") !== "0", strictT: params.get("strictT"),     // v5 Q: strict=0 → 엄격화 끔, strictT=<ms> → 그 시점에 고정(점검용)
    onClick: (c, ev) => select(c, ev),
  });
  const v2 = createV2(document.getElementById("v2"), data, { onHover, onClick: (c, ev) => select(c, ev) });
  const v3 = createV3(document.getElementById("v3"), data, { onHover, onClick: (c, ev) => select(c, ev) });     // v5-final-5 B: 확실성 목록 클릭·호버
  const v4 = createV4(document.getElementById("v4"), data);

  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  sub.resize(); v2.resize();
  v3.render(null);          // v5-final-5 B: 확실성 목록 행 높이는 배치가 끝난 뒤 잼

  // v5-final-2 A: 패널 제목은 js/strings.js에서
  d3.select("#map h2").text(STR.mapTitle);
  d3.select("#v2 h2").text(STR.v2Title);
  d3.select("#v3 h2").text(STR.v3Title);
  d3.select("#v4 h2 .t").text(STR.v4Title);

  // ---- 머리 띠 컨트롤 ----
  // v5-final-2 B: Labels: [Adapter] [Apple original] · Point color: [None] [Country] [Reviewer] · [✓] Aroma links · [✓] Name areas (≥50%) · [Reset zoom]
  const bar = d3.select("#map").append("div").attr("class", "toggles");
  const sep = () => bar.append("span").attr("class", "sep").text(STR.bar.sep);
  const seg = (label, options, onChange) => {
    const g = bar.append("span").attr("class", "seg");
    g.append("span").attr("class", "seg-label").text(label + " ");
    const btns = g.selectAll("button").data(options).join("button").attr("type", "button").text(d => d[1])
      .on("click", (ev, d) => set(d[0]));
    function set(v) { btns.classed("on", d => d[0] === v); onChange(v); }
    return set;
  };
  const setView = seg(STR.bar.labels, [["adapter", STR.bar.adapter], ["apple", STR.bar.apple]], v => { hideTip(); sub.setView(v); lineLegend.classed("apple", v !== "adapter").selectAll(".adapter-only").style("display", v === "adapter" ? null : "none");
    setRoads.enable(v === "adapter"); setDistricts.enable(v === "adapter"); colorLegend(colorMode); report(); });
  sep();
  const setColor = seg(STR.bar.pointColor, [["none", STR.bar.none], ["country", STR.bar.country], ["reviewer", STR.bar.reviewer]], c => { sub.setColor(c); colorLegend(c); });
  const chk = (label, fn) => {
    sep();
    const l = bar.append("label").style("margin-left", "0").style("margin-right", "4px");
    const box = l.append("input").attr("type", "checkbox").property("checked", true).on("change", ev => fn(ev.target.checked));
    l.append("span").text(" " + label);
    const set = v => { box.property("checked", v); fn(v); };
    // Apple 화면에서는 도로·구 경계가 그려지지 않음 → 체크 값은 그대로 두고 비활성(회색)만
    set.enable = on => { box.property("disabled", !on); l.classed("dis", !on); };
    return set;
  };
  const setRoads = chk(STR.bar.roads, on => { sub.setRoads(on); report(); });
  const setDistricts = chk(STR.bar.districts, on => { hideTip(); sub.setDistricts(on); report(); });
  sep();
  bar.append("button").attr("type", "button").attr("class", "reset").style("margin-left", "0").text(STR.bar.reset)
    .on("click", () => sub.svg.transition().duration(300).call(zoom.transform, fit()));
  // v5-final-3 1: [Clear selection] — 선택 없으면 비활성(회색), 있으면 진한 테두리
  const clearBtn = bar.append("button").attr("type", "button").attr("class", "reset clearbtn").text(STR.bar.clear).property("disabled", true)
    .on("click", () => { second = null; select(null); });

  // ---- 범례 (지도 왼쪽 아래): 도로(향 계열) + 구 + 점 색 ----
  const lineLegend = d3.select("#map").append("div").attr("class", "lines-legend");
  // v5d U2: 범례 접기. 접어도 맞춤 배율·라벨 배치는 펼친 범례 크기 그대로 (data-full-w/h를 장애물·맞춤에 씀)
  const legendFullH = () => { const n = lineLegend.node(); return n.dataset.fullH ? +n.dataset.fullH : n.offsetHeight; };
  const legToggle = lineLegend.append("span").attr("class", "lg-toggle").text(STR.legend.hide)
    .on("click", ev => { ev.stopPropagation(); setLegend(lineLegend.classed("collapsed")); });
  function setLegend(open) {
    const n = lineLegend.node();
    if (!open && !n.dataset.fullH) { n.dataset.fullW = n.offsetWidth; n.dataset.fullH = n.offsetHeight; }
    lineLegend.classed("collapsed", !open);
    legToggle.text(open ? STR.legend.hide : STR.legend.show);
    if (open) { delete n.dataset.fullW; delete n.dataset.fullH; }
  }
  // v5-final-3 5: 접힌 상태에서 범례 내용(점 색·화면)이나 창 크기가 바뀌면 펼친 크기를 다시 잼 (전에는 접을 때 잰 값이 남았음)
  function remeasureLegend() {
    const n = lineLegend.node();
    if (!lineLegend.classed("collapsed")) return;
    lineLegend.classed("collapsed", false); n.dataset.fullW = n.offsetWidth; n.dataset.fullH = n.offsetHeight; lineLegend.classed("collapsed", true);
  }
  // v5e L: 범례 = 견본 + 1~2단어. 글씨 #444 한 가지, 연회색은 '경계 없음' 견본에만
  const li = h => `<span class="li">${h}</span>`;
  const famN = f => new Set((data.roads.find(R => R.family === f) || { branches: [] }).branches.flatMap(b => [b.from, b.to])).size;
  // v5-final-2 C: 1줄 — Aroma links: 계열 칩 5개(도로가 없는 Floral 제외) + 이름. 클릭 = 단독 표시. 오른쪽 끝 Hide ▾
  const roadRow = lineLegend.append("div").attr("class", "legend-row first adapter-only");
  roadRow.append("span").attr("class", "lg-title").text(STR.legend.roadsTitle);
  roadRow.append("span").attr("class", "lg-items").selectAll("span.ln").data(Palette.familyOrder.filter(famN)).join("span").attr("class", "ln").attr("data-family", d => d)
    .html(d => `<i style="background:${Palette.family[d]}"></i>${Palette.familyLabel[d]}`)
    .on("click", (ev, d) => { ev.stopPropagation(); markLegend(sub.setSolo(d)); report(); });
  // 견본 SVG
  // 2줄 도로 견본(약 120px): 왼쪽 1/3 가는 점선(약한 구간, 지도와 같은 2px 4,3) → 가운데부터 오른쪽 끝까지 굵어지는 리본(2→14px, 지도 widthOf와 같은 범위)
  //   + 흰 › 2개(진해지는 쪽). 주석: 아래 왼쪽·오른쪽 = 폭 눈금, 위 = 화살표 뜻
  const ROAD_SW = (() => {
    const y = 18, x0 = 2, x1 = 42, x2 = 122, wAt = x => 2 + 12 * (x - x1) / (x2 - x1);
    const chev = x => { const b = Math.min(Math.max((wAt(x) + 0) * 0.32, 2.4), 4.5), a = b * 0.8; return `<path d="M${x - a},${y - b}L${x + a},${y}L${x - a},${y + b}" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`; };
    const t = (x, yy, anchor, s) => `<text x="${x}" y="${yy}" text-anchor="${anchor}" font-size="9" fill="#444">${s}</text>`;
    return `<svg width="126" height="36" style="overflow:visible">` +
      `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="#888" stroke-width="2" stroke-dasharray="4,3"/>` +
      `<path d="M${x1},${y - 1} L${x2},${y - 7} L${x2},${y + 7} L${x1},${y + 1} Z" fill="#888"/>` +
      chev(84) + chev(106) +
      t(95, 7, "middle", STR.legend.arrowNote) + t(x0, 34, "start", STR.legend.weakNote) + t(x2, 34, "end", STR.legend.strongNote) + `</svg>`;
  })();
  const SW = {
    same: `<svg width="30" height="10"><rect x="0" y="1" width="30" height="8" fill="#9a8fb0"/>` +
      `<line x1="2" y1="5" x2="28" y2="5" stroke="#fff" stroke-width="4.5" stroke-opacity="0.95" stroke-linecap="round"/>` +
      `<line x1="2" y1="5" x2="28" y2="5" stroke="${Palette.reviewer[1]}" stroke-width="2" stroke-dasharray="5,3" stroke-linecap="round"/></svg>`,
    poly: `<svg width="20" height="12"><path d="M2,6 C2,1 8,1 12,2 C18,3 19,9 14,11 C9,12 2,11 2,6 Z" fill="#000" fill-opacity="0.03" stroke="#444" stroke-width="1.2"/></svg>`,
  };
  // 2줄 — 도로 폭 견본 (리뷰어 색 모드일 때만 끝에 '같은 리뷰어' 견본)
  const shapeRow = lineLegend.append("div").attr("class", "legend-row width-row adapter-only");
  // 3줄 — Names: 범주 이름을 지도와 같은 모양으로
  // 서체는 body에서 물려받음(지도 글자와 같음). font-family 문자열의 따옴표가 style 속성을 끊지 않게 직접 넣지 않음
  const nameSw = (t, st) => `<span style="font-size:12px;${st}">${t}</span>`;
  const NS = STR.legend.nameSample;
  lineLegend.append("div").attr("class", "legend-row adapter-only").html(
    `<span class="lg-title">${STR.legend.namesTitle}</span><span class="lg-items">` +
    li(nameSw(NS.variety, "font-weight:700;color:#222")) +
    li(nameSw(NS.designation, "font-weight:700;font-variant:small-caps;color:#222")) +
    li(nameSw(NS.descriptor, "font-weight:400;color:#222")) +
    li(nameSw(NS.noArea, "font-style:italic;color:#777")) +
    li(SW.poly + " " + STR.legend.poly) +
    // v5-final-5 A: 출처 부제 견본 — "name" 아래 작은 회색 "X's style" + 주석
    li(`<span class="stylesw"><span style="font-size:12px;color:#222">${STR.legend.styleName}</span><span class="ssub">${STR.legend.styleSample}</span></span> ${STR.legend.styleNote}`) + `</span>`);
  // 4줄 — 점 (점 색 모드에서는 색 범례 항목 이름만)
  const pointLegend = lineLegend.append("div").attr("class", "legend-row");
  let colorMode = "none";
  const dot = (c, a) => `<span class="sw" style="background:${c};opacity:${a};margin-left:0"></span>`;
  function colorLegend(c) {
    colorMode = c;
    const L = STR.legend;
    shapeRow.html(`<span class="lg-title">${L.widthTitle}</span><span class="lg-items">` + ROAD_SW + `<span class="li">${L.widthNote}</span>` +
      (c === "reviewer" ? li(SW.same + " " + L.same) : "") + `</span>`);
    const adapter = sub.view === "adapter";
    const row = (t, h) => `<span class="lg-title">${t}</span><span class="lg-items">${h}</span>`;
    if (c === "country") pointLegend.html(row(L.pointColorTitle, data.topCountries.map(k => li(`${dot(data.countryColor(k), 1)}${k}`)).join("") + li(`${dot(data.countryColor("__other__"), 1)}${L.other}`)));
    else if (c === "reviewer") pointLegend.html(row(L.pointColorTitle, sub.topReviewers.map(k => li(`${dot(sub.reviewerColor(k), 1)}${k}`)).join("") + li(`${dot(Palette.reviewerOther, 1)}${L.otherNone}`)));
    else pointLegend.html(row(L.pointsTitle,
      (adapter ? li(dot("#555", 0.9) + " " + L.hitDot) : "") + li(dot("#BBB", 0.8) + " " + (adapter ? L.otherDot : L.anyDot))));
    remeasureLegend();
    sub.draw();
  }
  function markLegend(on) { lineLegend.selectAll("span.ln").classed("on", d => d === on).classed("dim", d => on && d !== on); }

  // ---- 줌 (맞춤 화면 대비 배율 1~8) ----
  const xs = data.points.map(p => p.x).sort(d3.ascending), ys = data.points.map(p => p.y).sort(d3.ascending);
  // 맞춤 범위: 점 1~99% 분위 + 모든 구 중심 (barrel sample처럼 바깥에 떨어진 구 이름이 잘리지 않게)
  const cxs = A.nodes.map(n => n.cx), cys = A.nodes.map(n => n.cy);
  const qx = [Math.min(d3.quantileSorted(xs, 0.01), d3.min(cxs)), Math.max(d3.quantileSorted(xs, 0.99), d3.max(cxs))];
  const qy = [Math.min(d3.quantileSorted(ys, 0.01), d3.min(cys)), Math.max(d3.quantileSorted(ys, 0.99), d3.max(cys))];
  function fit() {
    const { base, width, height } = sub;
    const legH = legendFullH() || 0, INSET = 30;
    const bx = [base.x(qx[0]), base.x(qx[1])], by = [base.y(qy[1]), base.y(qy[0])];
    const k = Math.min((width - 2 * INSET - 120) / (bx[1] - bx[0]), (height - 2 * INSET - legH) / (by[1] - by[0]));
    return d3.zoomIdentity.translate(width / 2, (height - legH) / 2).scale(k).translate(-(bx[0] + bx[1]) / 2, -(by[0] + by[1]) / 2);
  }
  const zoom = d3.zoom().on("zoom", ev => { sub.setTransform(ev.transform); hideTip(); report(); });     // v5e U2: 확대·이동 시 툴팁 사라짐
  sub.svg.call(zoom);
  function refit() {
    const f = fit();
    sub.setFitK(f.k);
    zoom.scaleExtent([f.k, f.k * 24]);          // v5c T2: 맞춤 대비 1~24배 (이전 1~8배)
    return f;
  }
  sub.svg.call(zoom.transform, refit());
  window.addEventListener("resize", () => {
    remeasureLegend();
    sub.resize(); v2.resize();
    d3.select("#v3").style("height", second != null ? `${document.getElementById("details").clientHeight - 1}px` : null);
    v3.render(selected, second); v4.render(selected, second);
    sub.svg.call(zoom.transform, refit());
  });

  // ---- 선택 ----
  const nm = c => A.byId.get(c).node_word || STR.detail.noName;
  function select(c, ev) {
    if (ev && ev.shiftKey && selected != null && c != null && c !== selected) second = c;
    else { selected = c; second = null; }
    sub.setSelection({ primary: selected, secondary: second });
    v2.setSelected(selected, second);
    // v5g F1: 비교는 V3 자리에서. V3 높이를 오른쪽 열의 보이는 높이에 맞춰, 비교 막대가 모두 첫 화면에 들어오게 (줄 수는 V3가 맞춤)
    d3.select("#v3").style("height", second != null ? `${document.getElementById("details").clientHeight - 1}px` : null);
    v3.render(selected, second);
    v4.render(selected, second);
    hideTip();                               // v5e U2: 선택이 바뀌면 툴팁 사라짐
    d3.select("#v4").style("display", second != null ? "none" : null);     // v5g F1: 비교 중에는 별도 구성 패널 숨김
    clearLink.style("display", selected == null ? "none" : "block");
    clearBtn.property("disabled", selected == null);
    report();
  }
  window.addEventListener("keydown", ev => { if (ev.key === "Escape") { second = null; select(null); } });
  // v5e U4: 구성(V4) 패널 접기 — 기본 접힘
  let v4Open = false;
  const v4h = d3.select("#v4 h2.fold").on("click", () => { v4Open = !v4Open; setV4Open(v4Open); });
  function setV4Open(open) { d3.select("#v4").classed("collapsed", !open); v4h.select(".caret").text(open ? "▾" : "▸"); if (open) v4.render(selected, second); }
  const v3title = document.querySelector("#v3 h2");
  const clearLink = d3.select("#v3").append("a").attr("class", "clearsel").text(STR.detail.clear)
    .style("left", `${v3title.offsetLeft + v3title.offsetWidth + 8}px`).on("click", () => { second = null; select(null); });

  // ---- 점 호버·고정 툴팁 (v5c T3) ----
  // 마우스에서 max(6px, r+3) 안의 가장 가까운 점(데이터 좌표 quadtree, 화면 거리로 판정) → 검은 링 + 툴팁. 호버하는 동안만
  const tip = Tooltip.create();      // v5-final-9 C: body 바로 아래 fixed (이전: #map 안 absolute)
  const esc = v => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  // 노드 단어 굵게: 정리된 단어의 어간(병합 변형 포함)으로 시작하는 단어
  const wordRe = c => {
    const n = A.byId.get(c), it = n && n.words.find(w => w.role === "node");
    if (!it) return null;
    const vs = [it.stems, ...it.merged_from.map(m => m.split("+"))];
    const escRe = x => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pat = vs.map(v => v.map(x => "\\b" + escRe(x) + "\\w*").join("[\\s-]+")).sort((a, b) => b.length - a.length).join("|");
    return new RegExp("(" + pat + ")", "gi");
  };
  function tipHtml(p) {
    const adapter = sub.view === "adapter", lines = [];
    const cl = p.cluster >= 0 ? p.cluster : null, cn = cl != null ? A.byId.get(cl) : null;
    const T = STR.tip;
    lines.push(`<div class="meta">${esc(p.taster) || T.noReviewer} · ${esc(p.country)} · ${esc(p.variety)}</div>`);
    lines.push(`<div>${cl != null ? T.cluster(cl, cn.node_word ? esc(cn.node_word) : "") : T.outside}</div>`);
    // "그 구" = 점이 들어 있는 구 경계(어댑터 화면), 없으면 점의 클러스터
    const inD = adapter ? sub.districtAt(p) : null;
    if (adapter) lines.push(`<div>${T.area(inD ? esc(inD.node_word) : null)}</div>`);
    const ref = inD ? inD.cluster : cl, refN = ref != null ? A.byId.get(ref) : null;
    if (refN && refN.node_word) {
      const hits = data.pointHits.get(ref);
      lines.push(`<div>${hits ? T.word(esc(refN.node_word), hits.has(p.id)) : T.fallback(esc(refN.node_word))}</div>`);
    }
    const stg = adapter ? sub.strictStage(p) : null;
    // v5d U1: 엄격화 줄 — τ 0.5 단계(선택 직후)는 원래 경계 줄과 같으므로 생략
    if (stg && stg.stage !== "0.5") lines.push(`<div>${stg.cls === "c" ? T.strictNone : T.strict(stg.stage, stg.cls === "a")}</div>`);
    let d = esc(p.description);
    const re = refN ? wordRe(ref) : null;
    if (re) d = d.replace(re, "<b>$1</b>");
    lines.push(`<div style="margin-top:3px">${d}…</div>`);
    return `<b>${esc(p.title) || T.noTitle}</b>` + lines.join("");
  }
  function placeTip() {
    const p = hoverPt;
    if (!p) return;
    const t = sub.screenOf(p), mr = mapEl.getBoundingClientRect();
    tip.place(mr.left + t.x, mr.top + TOP + t.y, { dx: 10, dyDown: 10, dyUp: 10 });
  }
  function showTip(p) {
    sub.setRing(p);
    if (!p) { tip.hide(); return; }
    tip.show(tipHtml(p));
    placeTip();
  }
  function hideTip() { if (hoverPt) { hoverPt = null; showTip(null); } }
  sub.svg.on("mousemove.pt", ev => {
    const [mx, my] = d3.pointer(ev, sub.svg.node()), t = sub.pointAt(mx, my, sub.hitR()), p = t ? t.p : null;
    if (p !== hoverPt) { hoverPt = p; showTip(p); }
  }).on("mouseleave.pt", hideTip);

  // ---- V3 빈 상태: 안내 한 줄만 (v5e U4. 평가 통계 문단 삭제 — 수치는 adapter_summary.json·results.md에 있음) ----
  // v5-final-5 B: 안내 한 줄 대신 구 확실성 목록 (detail.js renderEmpty)

  // ---- 디버그 ----
  function report() {
    const b = sub.placement();
    // v5-final-5 A: 끝에 출처 부제 수(그려짐/대상) 추가
    status.textContent = `${window.innerWidth}px · zoom ×${sub.relK().toFixed(2)} · district names ${b.shown}/${b.total} · hidden ${b.hidden} · ` +
      `moved(leader) ${b.moved} · overlapping ${b.forced.length}${b.forced.length ? " (" + b.forced.join(", ") + ")" : ""} · ` +
      `road words ${b.words}/${b.wordsTotal} · road names ${b.names} · apple labels ${b.appleHidden == null ? STR.debugAdapter : `${b.apple}/39 shown, ${b.appleHidden} hidden`} · selected ${selected ?? "-"} · ` +
      `V2 ${Object.entries(v2.counts()).map(([k, v]) => `${k}: ${Object.entries(v).map(([t, n]) => `${t} ${n}`).join("/")}`).join(" · ")}` +
      ` · arrows ${b.arrows ?? 0}` + (b.subsWanted ? ` · style subs ${b.subs}/${b.subsWanted}` : "");
  }

  // ---- 초기 상태 / URL 파라미터 ----
  setView(params.get("view") === "apple" ? "apple" : "adapter");
  setColor(["country", "reviewer"].includes(params.get("color")) ? params.get("color") : "none");
  if (params.get("roads") === "0") setRoads(false);
  if (params.get("districts") === "0") setDistricts(false);
  if (params.get("family")) markLegend(sub.setSolo(params.get("family")));
  sub.svg.call(zoom.transform, refit());              // 범례 높이 반영
  if (params.get("zoom")) {                            // zoom=x,y,k (데이터 좌표 중심, 맞춤 대비 배율)
    const [x, y, k] = params.get("zoom").split(",").map(Number);
    sub.svg.call(zoom.scaleTo, refit().k * k);
    sub.svg.call(zoom.translateTo, sub.base.x(x), sub.base.y(y));
  }
  if (params.get("demoZoom")) {
    const at = params.get("zoomAt") ? A.byId.get(+params.get("zoomAt")) : null;
    sub.svg.call(zoom.scaleTo, refit().k * +params.get("demoZoom"));
    if (at) sub.svg.call(zoom.translateTo, sub.base.x(at.cx), sub.base.y(at.cy));
  }
  if (params.get("hoverfam")) {          // 점검용: 그 계열 도로에 hover한 상태
    const g = d3.selectAll("#map g.seg").filter(d => d.R.family === params.get("hoverfam")).node();
    if (g) g.dispatchEvent(new MouseEvent("mouseenter"));
  }
  if (params.get("legend") === "0") setLegend(false);      // v5d U2: legend=0 → 접힌 상태로 시작 (맞춤은 이미 펼친 크기로 끝남)
  if (params.get("hover")) onHover(+params.get("hover"));
  if (params.get("select")) select(+params.get("select"));
  if (params.get("compare")) select(+params.get("compare"), { shiftKey: true });
  report();
  window.__app = { data, sub, v2, zoom, select, showTip };
})();

// 점검용: ?clicktest=1 → 합성 이벤트로 선택 경로 확인, 결과는 body[data-clicktest] (v5-final-3 1: 클릭 규칙 갱신)
// 지도 클릭은 실제 화면 위치의 맨 위 요소(elementFromPoint)에 보냄. 결과 = "단계 → V3 머리 굵은 글자"(비교면 머리 줄 전체)
if (new URLSearchParams(location.search).get("clicktest")) {
  (async () => {
    while (!window.__app) await new Promise(r => setTimeout(r, 50));
    const log = [], A = window.__app;
    const sel = () => d3.select("#v3 .detail").style("display") === "none" ? "(none)"
      : d3.selectAll("#v3 .hd b").size() > 1 ? d3.select("#v3 .hd").text() : d3.select("#v3 .hd b").text();
    const st = () => `${sel()} [btn ${document.querySelector(".toggles .clearbtn").disabled ? "off" : "on"}]`;
    const svg = document.querySelector("#map svg"), r = svg.getBoundingClientRect();
    const clickAt = ([x, y], shift) => { const e = document.elementFromPoint(x, y); e.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: x, clientY: y, shiftKey: !!shift })); return e.tagName; };
    const nameClick = (c, shift) => d3.selectAll("#map svg text").filter(d => d && d.n && d.n.cluster === c).node().dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: !!shift }));
    const empty = () => { for (let y = r.bottom - 160; y > r.top + 60; y -= 7) for (let x = r.right - 20; x > r.left + 20; x -= 7) if (document.elementFromPoint(x, y) === svg) return [x, y]; return null; };
    const inside = c => { for (const pth of d3.selectAll("#map svg path").filter(x => x && x.d && x.d.cluster === c).nodes()) { const b = pth.getBoundingClientRect();
      for (let y = b.top + 3; y < b.bottom; y += 4) for (let x = b.left + 3; x < b.right; x += 4) if (document.elementFromPoint(x, y) === pth) return [x, y]; } return null; };
    const roadOutside = () => { for (const g of document.querySelectorAll("#map g.seg path.body")) { const b = g.getBoundingClientRect();
      for (let y = b.top + 2; y < b.bottom; y += 3) for (let x = b.left + 2; x < b.right; x += 3) { const e = document.elementFromPoint(x, y);
        if (e === g && ![...document.querySelectorAll("#map svg > g:first-child path")].some(p => p.isPointInFill(new DOMPoint(x - r.left, y - r.top)))) return [x, y]; } } return null; };
    const pointOutside = () => { for (const p of A.data.points) { const s = A.sub.screenOf(p), x = Math.round(r.left + s.x), y = Math.round(r.top + s.y);
      if (x > r.left + 5 && x < r.right - 5 && y > r.top + 5 && y < r.bottom - 160 && document.elementFromPoint(x, y) === svg) return [x, y]; } return null; };
    // v5-final-5: MouseEvent의 clientX/Y는 정수로 잘림 → 점 좌표를 반올림한 자리로 찾음 (경계 1px 안쪽 점이 잘려 밖으로 나가던 점검 오류)
    const pointInside = c => { const hits = A.data.pointHits.get(c); for (const p of A.data.points) { if (!hits.has(p.id)) continue; const s = A.sub.screenOf(p), x = Math.round(r.left + s.x), y = Math.round(r.top + s.y);
      const e = document.elementFromPoint(x, y); if (e && e.__data__ && e.__data__.d && e.__data__.d.cluster === c) return [x, y]; } return null; };
    const esc = () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    try {
      const E = empty(), P29 = inside(29), PT = pointOutside(), PI = pointInside(29), RO = roadOutside();
      log.push(`start → ${st()}`);
      // v5-final-5 C: V2 점은 svg가 가장 가까운 점으로 판정 → 점 중심 화면 좌표로 클릭
      const v2At = c => { const b = d3.selectAll("#v2 path.pt").filter(d => d && d.cluster === c).node().getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
      { const [x, y] = v2At(29); document.querySelector("#v2 svg").dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: x, clientY: y })); } log.push(`V2 dot plum → ${st()}`);
      esc(); log.push(`Esc → ${st()}`);
      nameClick(3); log.push(`name chardonnay → ${st()}`);
      clickAt(E); log.push(`empty background → ${st()}`);
      nameClick(3); clickAt(P29); log.push(`inside plum area (background) → ${st()}`);
      clickAt(PI); log.push(`point inside plum area → ${st()}`);
      clickAt(PT); log.push(`point outside any area → ${st()}`);
      nameClick(3); if (RO) { clickAt(RO); log.push(`road outside any area → ${st()}`); } else log.push("road outside any area: no spot");
      nameClick(3); nameClick(22, true); log.push(`Shift+name pineapple → ${st()}`);
      clickAt(P29, true); log.push(`Shift+inside plum area → ${st()}`);
      clickAt(E, true); log.push(`Shift+empty background → ${st()}`);
      nameClick(3); document.querySelector(".toggles .clearbtn").click(); log.push(`Clear selection button → ${st()}`);
      nameClick(3); document.querySelector("#v3 .clearsel").dispatchEvent(new MouseEvent("click", { bubbles: true })); log.push(`V3 Clear link → ${st()}`);
      nameClick(3); const v2s = document.querySelector("#v2 svg"), vb = v2s.getBoundingClientRect();
      v2s.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: vb.left + 5, clientY: vb.top + 5 })); log.push(`V2 empty → ${st()}`);
      // Name areas 끔: 다각형 없음 → 지도 클릭은 항상 해제
      document.querySelectorAll(".toggles label input")[1].click();
      nameClick(3); clickAt(P29); log.push(`Name areas off, click where plum area was → ${st()}`);
      document.querySelectorAll(".toggles label input")[1].click();
      // Apple 원본: 지도 클릭은 항상 해제
      [...document.querySelectorAll(".toggles .seg button")].find(b => b.textContent === STR.bar.apple).click();
      A.select(3); clickAt(P29); log.push(`Apple view, click where plum area was → ${st()}`);
      [...document.querySelectorAll(".toggles .seg button")].find(b => b.textContent === STR.bar.adapter).click();
      d3.selectAll(".lines-legend span.ln").filter(d => d === "oak").node().dispatchEvent(new MouseEvent("click", { bubbles: true }));
      log.push(`legend Oak → ${d3.selectAll(".lines-legend span.ln.on").size()} on, segs ${d3.selectAll("#map g.seg").size()}`);
    } catch (e) { log.push("ERROR " + e.message); }
    document.body.setAttribute("data-clicktest", log.join(" | "));
  })();
}
