// V3 라벨 상세 + V4 구성 비교 (HTML). 값은 nodes.json / summary.json 그대로, 전체 비율만 points에서 셈.
const pctFmt = d3.format(".0%");
const pct1 = d3.format(".1%");

function barRow(label, value, opts = {}) {
  // label | 막대(0~100%) [+ 전체 비율 표시선] | 값
  const marker = opts.marker == null ? "" :
    `<span class="mk" style="left:${(opts.marker * 100).toFixed(1)}%" title="${STR.detail.overall(pctFmt(opts.marker))}"></span>`;
  return `<div class="row${opts.strong ? " strong" : ""}${opts.cls ? " " + opts.cls : ""}">` +
    `<span class="lb" title="${label.replace(/"/g, "&quot;")}">${label}</span>` +
    `<span class="tr"><span class="br" style="width:${(value * 100).toFixed(1)}%${opts.color ? `;background:${opts.color}` : ""}"></span>${marker}</span>` +
    `<span class="vl">${opts.fmt ? opts.fmt(value) : pctFmt(value)}</span></div>`;
}

// 비교 행: 라벨 | 위(첫 영역)·아래(두 번째 영역, 점선 무늬) 두 얇은 막대 + 전체 비율 표시선 | 두 값
function pairRow(label, a, b, marker, colA, colB, txt) {
  const mk = marker == null ? "" : `<span class="mk" style="left:${(marker * 100).toFixed(1)}%"></span>`;
  // 두 번째 영역 막대 = 그 영역 범주 색 + 빗금
  const hatch = c => `background:repeating-linear-gradient(135deg, ${c} 0 3px, #fff 3px 5px)`;
  return `<div class="prow"><span class="lb" title="${label}">${label}</span>` +
    `<span class="trs"><span class="tr"><span class="br" style="width:${(a * 100).toFixed(1)}%${colA ? `;background:${colA}` : ""}"></span>${mk}</span>` +
    `<span class="tr second"><span class="br" style="width:${(b * 100).toFixed(1)}%${colB ? ";" + hatch(colB) : ""}"></span>${mk}</span></span>` +
    `<span class="vls">${txt || `${pctFmt(a)} / ${pctFmt(b)}`}</span></div>`;
}

// v5g F1: 구성 비교 막대(국가·리뷰어·품종) — V3 비교 모드와 V4가 같이 씀. 값은 이전 V4 비교와 같은 계산
let __composition = null;
function composition(data) {
  if (__composition) return __composition;
  const share = (arr, key) => { const m = d3.rollup(arr, v => v.length / arr.length, key); return k => m.get(k) || 0; };
  const byCluster = d3.group(data.points, p => p.cluster);
  const localShare = (c, key, filter) => {
    const arr = (byCluster.get(c) || []).filter(filter || (() => true));
    const m = d3.rollup(arr, v => v.length / arr.length, key);
    return k => m.get(k) || 0;
  };
  const DIMS = [
    { title: STR.detail.dims.country, key: p => p.country, g: share(data.points, p => p.country) },
    { title: STR.detail.dims.reviewer, key: p => p.taster, filter: p => p.taster, g: share(data.points.filter(p => p.taster), p => p.taster) },
    { title: STR.detail.dims.variety, key: p => p.variety, g: share(data.points, p => p.variety) },
  ];
  const famBar = c => { const f = data.districtById.get(c).dominant_family; return f ? Palette.family[f] : "#555"; };
  // 두 영역 값 중 큰 순 nRows개
  const pairs = (c, c2, nRows) => DIMS.map(dim => {
    const sa = localShare(c, dim.key, dim.filter), sb = localShare(c2, dim.key, dim.filter);
    const vals = [...new Set([...(byCluster.get(c) || []), ...(byCluster.get(c2) || [])]
      .filter(dim.filter || (() => true)).map(dim.key))]
      .sort((x, y) => Math.max(sb(y), sa(y)) - Math.max(sb(x), sa(x))).slice(0, nRows);
    return `<div class="sub">${dim.title}</div>` + vals.map(v => pairRow(v, sa(v), sb(v), dim.g(v), famBar(c), famBar(c2))).join("");
  }).join("");
  const sharedTerms = (c, c2) => data.adapter.edges.filter(e =>
    (e.source === c && e.target === c2) || (e.source === c2 && e.target === c)).flatMap(e => e.terms);
  return (__composition = { pairs, sharedTerms, famBar });
}

// v5e U4: 엄격화 = 작은 막대 3개(τ 0.5/0.6/0.7). 길이 = 경계 안 점 수(τ 0.5 대비), 오른쪽 = 적중률. 사라진 단계는 빈 막대 + "사라짐"
const STRICT_KEY = `<div class="key"><svg width="22" height="8"><line x1="1" y1="4" x2="21" y2="4" stroke="#999" stroke-width="1" stroke-dasharray="4,3"/></svg> ${STR.detail.strictOrig} · ` +
  `<svg width="22" height="8"><line x1="1" y1="4" x2="21" y2="4" stroke="#444" stroke-width="2"/></svg> ${STR.detail.strictStrict}</div>`;
function strictBars(c, DD, data) {
  const T = data.districtTauById.get(c);
  if (!DD.polygons.length || !T) return "";
  // v5-final-7 A: 막대 = τ별 구 안 리뷰 수(τ0.5 = 100%), 오른쪽 = 수(τ0.5 대비 %). v5-final-9 A: 적중률 열 삭제 → 행 호버 툴팁(data-tip)
  const n0 = T.taus["0.5"].n_inside, name = data.adapter.byId.get(c).node_word || STR.detail.noName;
  const attr = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  return `<div class="strict">` + STRICT_KEY + `<div class="sgrid">` +
    `<span></span><span></span><span class="sh">${STR.detail.strictN}</span>` +
    ["0.5", "0.6", "0.7"].map(k => {
      const t = T.taus[k], gone = !t.polygons.length;
      return gone
        ? `<div class="srow" data-tip="${attr(STR.detail.strictTipGone(k))}"><span class="lb">τ ${k}</span><span class="tr gone"></span><span class="v1">${STR.detail.gone}</span></div>`
        : `<div class="srow" data-tip="${attr(STR.detail.strictTip(k, t.n_inside, pctFmt(t.inside_hit), name))}"><span class="lb">τ ${k}</span>` +
          `<span class="tr"><span class="br" style="width:${(t.n_inside / n0 * 100).toFixed(1)}%;background:${k === "0.5" ? "#999" : "#444"}"></span></span>` +
          `<span class="v1">${t.n_inside} (${pctFmt(t.n_inside / n0)})</span></div>`;
    }).join("") + `</div></div>`;
}

function createV3(container, data, opts = {}) {
  const el = d3.select(container);
  const empty = el.select(".placeholder");
  const cert = empty.append("div").attr("class", "cert");
  const body = el.append("div").attr("class", "detail").style("display", "none");
  // v5-final-9 A·C: τ 행 툴팁 (body 바로 아래 fixed)
  const tauTip = Tooltip.create();
  body.on("mousemove.tau", ev => {
    const r = ev.target.closest && ev.target.closest(".srow");
    if (!r) { tauTip.hide(); return; }
    tauTip.show(r.dataset.tip).place(ev.clientX, ev.clientY, { dx: 12, dyDown: 14, dyUp: 10 });
  }).on("mouseleave.tau", () => tauTip.hide());

  // V3: Apple 4단어가 어댑터에서 어떤 역할이 되었나 (노드 / 엣지 → 연결 영역 / 병합 / 버림 + 이유)
  const AN = data.adapter.byId;
  const nameOfC = k => AN.get(k).node_word || `#${k}`;
  // v5e U4: 지운 문장(정밀도, 다른 라벨 수, 바뀐 이유, 최다 리뷰어·국가, 전체 35개 영역 줄)은 shots/v3_text_dump.csv로 옮김
  // v5g F1: 비교 모드(Shift+클릭 두 구) — 머리 줄 / 향 프로필 lift 비교 6줄 / 공유 라벨 단어 / 구성 비교 막대
  function renderCompare(c, c2) {
    const comp = composition(data), nm = k => AN.get(k).node_word || STR.detail.noName, T = STR.detail;
    const D1 = data.districtById.get(c), D2 = data.districtById.get(c2);
    const LMAX = Math.max(3, d3.max([...Object.values(D1.family_lift), ...Object.values(D2.family_lift)]));
    const f01 = v => Math.min(v, LMAX) / LMAX;
    const prof = Palette.familyOrder.map(f => pairRow(Palette.familyLabel[f], f01(D1.family_lift[f]), f01(D2.family_lift[f]), 1 / LMAX,
      Palette.family[f], Palette.family[f], `×${D1.family_lift[f].toFixed(1)} / ×${D2.family_lift[f].toFixed(1)}`)).join("");
    const shared = comp.sharedTerms(c, c2);
    const head = `<div class="hd"><b>${nm(c)}</b> <span class="note">${T.top1}</span> ${T.vs} <b>${nm(c2)}</b> <span class="note">${T.bottom2}</span></div>` +
      `<div class="sub">${T.profile}</div>${prof}` +
      `<div class="${shared.length ? "" : "note"}" style="margin-top:4px">${shared.length ? T.sharedWords(shared.join(", ")) : T.noShared}</div>`;
    // 구성 줄 수: 패널을 넘지 않는 가장 큰 값 (빈 공간을 줄이고 잘리지 않게)
    const node = body.node();
    for (const n of [6, 5, 4, 3, 2]) { body.html(head + comp.pairs(c, c2, n)); if (node.scrollHeight <= node.clientHeight + 1) break; }
  }
  // v5-final-5 B: 빈 상태 = 구 확실성 목록. 경계 있는 20개 구 = 이름(지도와 같은 글자 모양) · 막대(τ0.7 유지율 = n0.7/n0.5) · %.
  //   막대 색 = V2 점과 같은 대표 향 색. 유지율 내림차순, 사라진 구는 빈 막대 + "vanishes". 아래에 경계 없는 구 칩.
  //   행/칩 클릭 = 그 구 선택, 호버 = 지도·V2 강조. 행 높이는 보이는 높이에 맞춰 18→12px (넘치면 console.info)
  const STY = { variety: "font-weight:700", place: "font-weight:700;font-style:italic", designation: "font-weight:700;font-variant:small-caps",
                descriptor: "font-weight:400", fallback: "font-weight:400;color:#999" };
  const certRows = (() => {
    const rows = [], none = [];
    for (const n of data.adapter.nodes) {
      if (!n.node_word) continue;
      const D = data.districtById.get(n.cluster), T = data.districtTauById.get(n.cluster);
      if (!D || !D.polygons.length || !T) { none.push(n); continue; }
      const n5 = T.taus["0.5"].n_inside, t7 = T.taus["0.7"], gone = !t7.polygons.length;
      rows.push({ n, kind: Palette.kindOf(n), keep: gone || !n5 ? 0 : t7.n_inside / n5, gone,
                  col: Palette.familyColorOrGrey(D.dominant_family), sty: data.styleOf(n.cluster) });
    }
    rows.sort((p, q) => (p.gone - q.gone) || (q.keep - p.keep) || (q.n.n - p.n.n));
    none.sort((p, q) => q.n - p.n);
    return { rows, none };
  })();
  function renderEmpty() {
    const { rows, none } = certRows, esc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const rowHtml = r => `<div class="crow" data-c="${r.n.cluster}"><span class="cn"><span style="${STY[r.kind] || ""}">${esc(r.n.node_word)}</span>` +
      (r.sty ? `<span class="csty"> · ${esc(STR.style.sub(r.sty.surname))}</span>` : "") + `</span>` +
      `<span class="ctr${r.gone ? " gone" : ""}"><span class="cbr" style="width:${(r.keep * 100).toFixed(1)}%;background:${r.col}"></span></span>` +
      `<span class="cvl">${r.gone ? STR.detail.vanishes : pctFmt(r.keep)}</span></div>`;
    cert.html(`<div class="chd">${STR.detail.certTitle}</div><div class="note cdesc">${STR.detail.certDesc}</div>` +
      `<div class="crows">${rows.map(rowHtml).join("")}</div>` +
      `<div class="cnone"><span class="note">${STR.detail.noAreaList(none.length)}</span> ` +
      none.map(n => `<span class="cchip" data-c="${n.cluster}">${esc(n.node_word)}</span>`).join("") + `</div>`);
    // 행 높이: 보이는 높이(오른쪽 열 스크롤 상자 기준)에 들어가는 가장 큰 값
    const det = container.closest("#details"), ph = empty.node();
    const avail = Math.min(ph.clientHeight, det ? det.clientHeight - ph.offsetTop - 6 : Infinity);
    let fit = false;
    for (let h = 18; h >= 12; h--) {
      cert.style("--crow-h", `${h}px`);
      if (cert.node().scrollHeight <= avail) { fit = true; break; }
    }
    cert.attr("data-fit", fit ? "1" : "0");
    if (!fit) console.info("V3 certainty list does not fit", cert.node().scrollHeight, avail);
    cert.selectAll(".crow, .cchip")
      .on("click", function (ev) { opts.onClick && opts.onClick(+this.dataset.c, ev); })
      .on("mouseenter", function () { opts.onHover && opts.onHover(+this.dataset.c); })
      .on("mouseleave", () => opts.onHover && opts.onHover(null));
  }

  function render(c, c2) {
    tauTip.hide();
    if (c != null && c2 != null) { empty.style("display", "none"); body.style("display", null); renderCompare(c, c2); return; }
    const d = c == null ? null : data.nodeById.get(c);
    const a = c == null ? null : AN.get(c);
    empty.style("display", d ? "none" : null);
    body.style("display", d ? null : "none");
    if (!d) { renderEmpty(); return; }
    const itemOf = w => a.words.find(it => it.stems.includes(w.stem)) || null;
    const linked = it => data.adapter.edges.filter(e => (e.source === c || e.target === c) && e.terms.includes(it.word))
      .map(e => nameOfC(e.source === c ? e.target : e.source));
    // 칩 색: 노드 = 범주 색 채움 + 흰 글자 / 엣지(노선) = 노선 색 테두리 / 병합 = 회색 테두리 / 버림 = 옅은 회색 + 취소선
    const chips = it => {
      if (!it) return "";
      const out = [];
      // v4: 색은 향 계열 전용 → 칩은 회색 톤
      const T = STR.detail;
      if (it.role === "node") out.push([a.fallback ? T.chipNodeFallback : T.chipNode, "background:#555;border-color:#555;color:#fff"]);
      if (it.role === "edge") { const l = linked(it); out.push([l.length ? T.chipShared(l.join(", ")) : T.chipUnique, "border-color:#777;border-width:1.5px;color:#333"]); }
      if (it.role === "dropped") out.push([T.chipDropped(it.reason), "background:#f0f0f0;border-color:#ddd;color:#999;text-decoration:line-through"]);
      if (it.merged_from.length) out.push([T.chipMerged(it.merged_from.join(" + "), it.word), "border-color:#999"]);
      return out.map(([t, st]) => `<span class="chip" style="${st}">${t}</span>`).join(" ");
    };
    const words = d.baseline_words.map(w => {
      const it = itemOf(w);
      return `<div class="wrow"><div class="wlab"><b>${w.word}</b> ${chips(it)}</div>${barRow("", w.support, { color: it && it.role === "node" ? "#555" : "#aaa" })}</div>`;
    }).join("") + barRow(STR.detail.all4, d.all4_frac, { strong: true, fmt: pct1 });
    // 대표 리뷰: 노드 단어 첫 등장 앞뒤 12단어 창, 노드 단어(병합 변형 포함) 굵게 — 기본 접힘
    const esc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const win = w => (w.pre ? "… " : "") + w.tokens.map(([t, b]) => b ? `<b>${esc(t)}</b>` : esc(t)).join(" ") + (w.post ? " …" : "");
    const reviews = a.rep_reviews.slice(0, 3).map(r =>
      `<div class="rev"><div class="meta">${r.taster || STR.detail.noReviewer} · ${r.country || STR.detail.noCountry} · ${r.variety || ""}</div>` +
      `<div class="txt">${r.window ? win(r.window) : esc(r.text)}</div></div>`).join("");
    // 향 프로필: 6계열 lift 가로 막대 (계열 색, 1.0 기준선, 1.5 점선) — 그대로
    const DD = data.districtById.get(c);
    const LMAX = Math.max(3, d3.max(Object.values(DD.family_lift)));
    const pos = v => (Math.min(v, LMAX) / LMAX * 100).toFixed(1);
    const profile = `<div class="sub">${STR.detail.profile}${DD.dominant_family ? ` · ${STR.detail.top}: <b style="color:${Palette.familyDark[DD.dominant_family]}">${Palette.familyLabel[DD.dominant_family]}</b>` : ` · ${STR.detail.noTop}`}</div>` +
      Palette.familyOrder.map(f => `<div class="row"><span class="lb">${Palette.familyLabel[f]} <span class="note">${DD.family_top_term[f]}</span></span>` +
        `<span class="tr"><span class="br" style="width:${pos(DD.family_lift[f])}%;background:${Palette.family[f]}"></span>` +
        `<span class="mk" style="left:${pos(1)}%" title="${STR.detail.avg}"></span><span class="mk dash" style="left:${pos(1.5)}%" title="1.5"></span></span>` +
        `<span class="vl">×${DD.family_lift[f].toFixed(1)}</span></div>`).join("");
    // 경계 상태 한 줄
    const boundary = `<div class="note">${DD.polygons.length ? STR.detail.hasArea(pctFmt(DD.inside_hit)) : (DD.fallback ? STR.noBoundary.fallback : noBoundarySentence(DD))}</div>`;
    body.html(
      `<div class="note v3sub">${STR.v3Sub}</div>` +          // v5-final-3 3: 단일 선택 때만 부제
      `<div class="hd"><b>${a.node_word || STR.detail.noNodeWord}</b> <span class="note">${STR.detail.head(c, d.n, a.apple_label)}</span></div>` +
      (data.styleOf(c) ? `<div class="note vstyle">${STR.style.long(data.styleOf(c).reviewer, pctFmt(data.styleOf(c).share))}</div>` : "") +   // v5-final-5 A
      profile + boundary + strictBars(c, DD, data) +
      `<div class="sub">${STR.detail.apple4}</div>${words}` +
      `<details class="revs"><summary>${STR.detail.reviews(false)}</summary>${reviews}</details>`);
    body.select("details.revs").on("toggle", function () { d3.select(this).select("summary").text(STR.detail.reviews(this.open)); });
  }
  render(null);
  return { render };
}

function createV4(container, data) {
  const famBar = c => { const f = data.districtById.get(c).dominant_family; return f ? Palette.family[f] : "#555"; };
  const el = d3.select(container);
  const empty = el.select(".placeholder").text(STR.detail.v4Empty);
  const body = el.append("div").attr("class", "detail").style("display", "none");

  // 전체 데이터 비율 (표시선): 국가·품종 = 전체 리뷰, 리뷰어 = 리뷰어 있는 리뷰 (nodes.json 상위 5와 같은 분모)
  const share = (arr, key) => { const m = d3.rollup(arr, v => v.length / arr.length, key); return k => m.get(k) || 0; };
  const gCountry = share(data.points, p => p.country);
  const gTaster = share(data.points.filter(p => p.taster), p => p.taster);
  const gVariety = share(data.points, p => p.variety);

  // 영역별 비율 (점 데이터에서, nodes.json 상위 5와 같은 분모): 국가·품종 = 영역 전체, 리뷰어 = 리뷰어 있는 리뷰
  const byCluster = d3.group(data.points, p => p.cluster);
  const localShare = (c, key, filter) => {
    const arr = (byCluster.get(c) || []).filter(filter || (() => true));
    const m = d3.rollup(arr, v => v.length / arr.length, key);
    return k => m.get(k) || 0;
  };
  const DIMS = [
    { title: STR.detail.dims.country, key: p => p.country, g: gCountry },
    { title: STR.detail.dims.reviewer, key: p => p.taster, filter: p => p.taster, g: gTaster },
    { title: STR.detail.dims.variety, key: p => p.variety, g: gVariety },
  ];
  const nm = d => data.adapter.byId.get(d.cluster).node_word || STR.detail.noName;
  // 선택 영역이 라벨 단어를 공유하는 다른 영역 (adapter_edges)
  const sharedLine = c => {
    const es = data.adapter.edges.filter(e => e.source === c || e.target === c);
    if (!es.length) return `<div class="note">${STR.detail.v4NoShared}</div>`;
    const byWord = d3.groups(es.flatMap(e => e.terms.map(t => [t, e.source === c ? e.target : e.source])), x => x[0]);
    return `<div>${STR.detail.v4Shared}` + byWord.map(([w, l]) =>
      `<b>${w}</b> → ${l.map(x => data.adapter.byId.get(x[1]).node_word || "#" + x[1]).join(", ")}`).join(" · ") + `</div>`;
  };

  function render(c, c2) {
    const d = c == null ? null : data.nodeById.get(c);
    const d2 = c2 == null ? null : data.nodeById.get(c2);
    empty.style("display", d ? "none" : null);
    body.style("display", d ? null : "none");
    if (!d) return;
    if (!d2) {
      const block = (title, list, g, k) => `<div class="sub">${title}</div>` +
        list.slice(0, k).map(x => barRow(x.value, x.share, { marker: g(x.value), color: famBar(c) })).join("");
      const node = body.node();
      for (const k of [5, 4, 3]) {            // 패널을 넘치면 블록당 줄 수를 줄임
        body.html(
          `<div class="hd"><b>${nm(d)}</b> <span class="note">${STR.detail.v4Note}</span></div>` +
          sharedLine(c) +
          block(STR.detail.dims.country, d.countries_top5, gCountry, k) +
          block(STR.detail.dims.reviewer, d.tasters_top5_taster_present, gTaster, k) +
          block(STR.detail.dims.variety, d.varieties_top5, gVariety, k));
        if (node.scrollHeight <= node.clientHeight + 1) break;
      }
      return;
    }
    // 비교 모드: 같은 값 축에 두 영역을 위아래로 (위 = 첫 번째, 아래 = 두 번째), 값은 두 영역 값 중 큰 순 4개
    const shared = data.adapter.edges.filter(e =>
      (e.source === c && e.target === c2) || (e.source === c2 && e.target === c)).flatMap(e => e.terms);
    const head = `<div class="hd"><b>${nm(d)}</b> <span class="note">${STR.detail.top1}</span> ${STR.detail.vs} <b>${nm(d2)}</b> <span class="note">${STR.detail.bottom2}</span></div>` +
      `<div class="${shared.length ? "" : "note"}">${shared.length ? STR.detail.sharedWords(shared.join(", ")) : STR.detail.noShared}</div>`;
    // 블록당 줄 수: 4줄로 그려 보고 패널을 넘치면 3줄, 2줄로 줄임 (잘리지 않게)
    const build = nRows => head + composition(data).pairs(c, c2, nRows);
    const node = body.node();
    for (const n of [4, 3, 2]) { body.html(build(n)); if (node.scrollHeight <= node.clientHeight + 1) break; }
  }
  render(null);
  return { render };
}
