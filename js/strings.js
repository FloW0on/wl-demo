// v5-final-2 A: 화면에 보이는 모든 문자열 (영어). 다른 파일은 여기서만 글자를 가져온다. 데이터·계산은 그대로.
const STR = {
  // 제목 (탭 제목은 index.html <title> 그대로)
  mapTitle: "Labelpolis — Mapping where embedding-map labels hold",
  v2Title: "What formed each district: wine origin or reviewer?",
  v3Title: "District detail",
  v3Sub: "how the adapter changed Apple's label",      // 단일 선택 때만 부제
  v4Title: "Composition (country · reviewer · variety)",

  // 향 계열 · 이름 범주
  family: { red_fruit: "Red fruit", black_fruit: "Black fruit", white_fruit: "White fruit", oak: "Oak", floral: "Floral", earth_herb: "Earth & herb" },
  category: { variety: "Variety", place: "Place", designation: "Designation", descriptor: "Descriptor", fallback: "Fallback" },
  noArea: "No area",
  // v5-final-5 A: 출처 부제 (리뷰어 문체로 만들어진 구)
  style: {
    sub: s => `${s}'s style`,                                            // 지도 이름 아래
    long: (full, pct) => `formed by ${full}'s style, ${pct} of named reviews`,   // V2 툴팁 · V3 머리
  },

  // 툴바
  bar: {
    labels: "Labels:", adapter: "Adapter", apple: "Apple original",
    pointColor: "Point color:", none: "None", country: "Country", reviewer: "Reviewer",
    roads: "Aroma links", districts: "Name areas (≥50%)", reset: "Reset zoom", clear: "Clear selection", sep: "·",
  },

  // 지도 범례
  legend: {
    hide: "Hide ▾", show: "Legend ▸",
    roadsTitle: "Aroma links", noRoad: "no link drawn",
    widthTitle: "Link width", widthNote: "how often this aroma appears here, vs. average",
    weakNote: "below ×1",               // roads.py WEAK_STRENGTH = 1.0 (점선 구간)
    strongNote: "×3 of average",        // widthOf: strength 3에서 최대 폭
    arrowNote: "› stronger this way",
    same: "same top reviewer at both ends",
    namesTitle: "Names",
    nameSample: { variety: "Variety", designation: "Designation", descriptor: "Descriptor", noArea: "No area" },
    poly: "≥50% of reviews here contain the name",
    styleName: "name", styleSample: "X's style", styleNote: "formed by one reviewer's wording",
    pointsTitle: "Points", pointColorTitle: "Point color",
    hitDot: "review containing the name", otherDot: "other review", anyDot: "review",
    other: "other", otherNone: "other / none",
  },

  // 경계 없음 (지도 이름 툴팁 · V3)
  noBoundary: {
    lostTo: x => `No area — this name's land belongs to '${x}'`,
    scattered: "No area — too small and scattered to draw",
    minority: "No area — fewer than half of reviews contain the name",
    fallback: "No area — fallback name (all label words are common)",
    hasArea: w => `${w} — area drawn`,
  },

  // 도로 툴팁 (SVG title)
  road: {
    support: (a, b) => `aroma share ${a} / ${b}`,
    top: (a, b, same) => `top word ${a}${same ? " (same)" : " → " + b}`,
    same: r => `same top reviewer: ${r}`,
    weak: "weak segment (below ×1 or few reviews)",
  },

  // 점 툴팁
  tip: {
    noReviewer: "no reviewer", noTitle: "(no title)",
    cluster: (c, w) => `Cluster: #${c}${w ? ` (${w})` : ""}`, outside: "Cluster: none",
    area: inside => `Name area (τ 0.5): ${inside ? `inside <b>${inside}</b>` : "outside"}`,
    word: (w, has) => `Name “${w}”: ${has ? "<b>present</b>" : "absent"}`,
    fallback: w => `“${w}”: fallback name, not judged`,
    strictNone: "<b>name absent</b>",
    strict: (tau, inside) => `Strict area (τ ${tau}): <b>${inside ? "inside · has name" : "outside · has name"}</b>`,
  },

  // V2
  v2: {
    x: "Share of top country", y: "Share of top reviewer",
    above: "X's style zone (top reviewer ≥ 50% and > top country)", below: "Formed by the wine's origin",     // v5-final-7 B: 위 주석 = 음영 영역 설명
    zone: "X's style zone",
    zoneCount: n => `${n} districts · hover or click for names`,     // v5-final-9 B': 영역 주석 셋째 줄 (n = 영역 안 점 수)
    tip: (name, kind, n, tc, tcs, tt, tts, single, style) => `<b>${name}</b> (${kind}, ${n} reviews)<br>Top country ${tc} ${tcs}<br>Top reviewer ${tt} ${tts}` +
      (style ? `<br><i>${style}</i>` : "") +
      (single ? "<br>Top reviewer covers one country only — reviewer and origin can't be separated" : ""),
  },

  // V3 · V4
  detail: {
    guide: "Click a district on the map or a dot in V2",
    clear: "Clear",
    noName: "(no name)", noNodeWord: "(no node word)",
    head: (c, n, apple) => `district #${c} · ${n} reviews · Apple label ${apple}`,
    profile: "Aroma profile (lift)", top: "top", noTop: "no top aroma", avg: "1.0 = average",
    hasArea: hit => `Area drawn · ${hit} of reviews inside contain the name`,
    strictOrig: "original area", strictStrict: "strict area", gone: "gone",
    strictN: "reviews in area",     // v5-final-7 A: τ 막대 열 머리. v5-final-9 A: 적중률 열은 행 툴팁으로
    strictTip: (tau, n, hit, name) => `τ ${tau}: ${n} reviews in area, ${hit} contain "${name}"`,
    strictTipGone: tau => `τ ${tau}: no area left`,
    apple4: "Apple 4 words", all4: "all 4 words",
    reviews: open => `Sample reviews ${open ? "▾" : "▸"}`,
    noReviewer: "no reviewer", noCountry: "no country",
    // 칩
    chipNode: "node", chipNodeFallback: "node (fallback: all words common)",
    chipShared: l => `shared → ${l}`, chipUnique: "unique to this label",
    chipMerged: (from, to) => `merged: ${from} → ${to}`,
    // 버림 이유: 데이터 문자열(한국어)을 화면에서만 영어로
    chipDropped: reason => {
      if (reason === "형식어") return "dropped: template word";
      const m = /(\d+)%\s*≥\s*(\d+)%/.exec(reason || "");
      return m ? `dropped: common word (in ${m[1]}% of reviews ≥ ${m[2]}%)` : `dropped: ${reason}`;
    },
    // 비교
    top1: "(top, solid)", bottom2: "(bottom, dashed)", vs: "vs",
    sharedWords: w => `Shared Apple label words: <b>${w}</b>`, noShared: "No shared Apple label words",
    dims: { country: "Country", reviewer: "Reviewer (reviews with a reviewer)", variety: "Variety" },
    // V4
    // v5-final-5 B: V3 빈 상태 = 구 확실성 목록
    certTitle: "How certain is each name?",
    certDesc: "reviews kept when the threshold rises from 50% to 70%",
    vanishes: "vanishes", noAreaList: n => `No area (${n}):`,
    v4Empty: "Select a district to see its country · reviewer · variety mix",
    v4Note: "line = all data · Shift+click = compare",
    v4Shared: "Shared label words: ", v4NoShared: "No district shares a label word",
    overall: v => `all data ${v}`,
  },
  debugAdapter: "-(adapter view)",
};
