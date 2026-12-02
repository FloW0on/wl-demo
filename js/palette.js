// v3 색 정의 (지도·V2·V3·V4 공통, 이 파일 한 곳에서만 정의)
const Palette = {
  // 단어 범주
  category: {
    variety: "#8E1B3A",
    place: "#2E7D32",
    designation: "#B07A12",
    descriptor: "#13808A",
    fallback: "#9E9E9E",
  },
  // 정류장 이름 글자색: 범주 색의 진한 톤
  categoryDark: {
    variety: "#5E1026",
    place: "#1B5E20",
    designation: "#7A5409",
    descriptor: "#0B5A61",
    fallback: "#757575",
  },
  categoryLabel: STR.category,     // v5-final-2: 화면 글자는 js/strings.js
  // 점 기본색
  pointGrey: "#B8B8B8",
  // 리뷰어 상위 8명: 범주 색(자주·초록·황토·청록·회색)과 겹치지 않는 색
  reviewer: ["#4E79A7", "#F28E2B", "#B07AA1", "#FF9DA7", "#9C755F", "#A0CBE8", "#FFBE7D", "#D4A6C8"],
  reviewerOther: "#C8C8C8",
  ink: "#222",
  tick: "#444",
};
// v4: 향 계열 색 (지도의 hue는 이것만; 범주는 글자 모양으로)
Palette.family = { red_fruit: "#C8323C", black_fruit: "#4B2A5E", white_fruit: "#E3B505", oak: "#8B5A2B", floral: "#D96BA8", earth_herb: "#4E8B3A" };
Palette.familyDark = { red_fruit: "#8E1F28", black_fruit: "#2E1839", white_fruit: "#7A5F00", oak: "#5A3A1B", floral: "#9C3D72", earth_herb: "#2F5A22" };
Palette.familyLabel = STR.family;
Palette.familyOrder = ["red_fruit", "black_fruit", "white_fruit", "oak", "floral", "earth_herb"];
Palette.familyColorOrGrey = f => f ? Palette.family[f] : "#8a8a8a";
// 노드의 표시 범주 (대체 노드는 fallback)
Palette.kindOf = a => (!a.node_word || a.fallback) ? "fallback" : a.node_category;
Palette.colorOf = a => Palette.category[Palette.kindOf(a)];
Palette.darkOf = a => Palette.categoryDark[Palette.kindOf(a)];

// 글자 폭 측정용 (v2.js 등에서 사용; v2의 map.js에 있던 것)
const measureCtx = document.createElement("canvas").getContext("2d");
