// 데이터 로드. 재계산 없음 — 형 변환만.
const Data = {};

Data.load = async function () {
  const [points, nodes, edges, shade, summary, aNodes, aEdges, aSummary, lines, roads, districts, districtPoints, districtsTau, pointHitsRaw] = await Promise.all([
    d3.csv("data/points.csv", d => ({
      id: +d.id, x: +d.x, y: +d.y, country: d.country, variety: d.variety, province: d.province,
      points: +d.points, price: d.price === "" ? null : +d.price, cluster: +d.cluster,
      title: d.title, taster: d.taster_name || null, description: d.description,
      assigned: +d.assigned_node,
    })),
    d3.json("data/nodes.json"),
    d3.json("data/edges.json"),
    d3.json("data/shade.json"),
    d3.json("data/summary.json"),
    d3.json("data/adapter_nodes.json"),     // v2 라벨 어댑터 (prep/adapter.py)
    d3.json("data/adapter_edges.json"),
    d3.json("data/adapter_summary.json"),
    d3.json("data/adapter_lines.json"),      // v3 노선 (v4에서는 그리지 않음)
    d3.json("data/roads.json"),              // v4 향 계열 도로
    d3.json("data/districts.json"),          // v4 확실성 구 경계 + 향 프로필
    d3.json("data/district_points.json"),
    d3.json("data/districts_tau.json"),       // v5 Q: 엄격화 τ 0.5 / 0.6 / 0.7 경계
    d3.json("data/point_hits.json"),          // v5c T3: 구별 노드 단어가 든 리뷰 id (점 툴팁)
  ]);

  // 국가 색: 상위 9개 국가 + 기타 회색
  const topCountries = d3.rollups(points, v => v.length, d => d.country)
    .sort((a, b) => b[1] - a[1]).slice(0, 9).map(d => d[0]);
  const palette = d3.schemeTableau10.slice(0, 9);
  const countryColor = c => {
    const i = topCountries.indexOf(c);
    return i >= 0 ? palette[i] : "#bbbbbb";
  };
  points.forEach(p => { p.color = countryColor(p.country); });

  const nodeById = new Map(nodes.map(n => [n.cluster, n]));
  const adapter = { nodes: aNodes, byId: new Map(aNodes.map(n => [n.cluster, n])), edges: aEdges, summary: aSummary };
  const districtById = new Map(districts.map(d => [d.cluster, d]));
  const districtTauById = new Map(districtsTau.map(d => [d.cluster, d]));
  const pointHits = new Map(Object.entries(pointHitsRaw).map(([c, ids]) => [+c, new Set(ids)]));
  // v5-final-5 A: 출처 부제 — 최다 리뷰어 비율(리뷰어 있는 리뷰 기준) ≥ 0.5 이고 최다 국가 비율보다 클 때 (V2 대각선 위). 값은 nodes.json 그대로
  const styleById = new Map(nodes.filter(n => n.top_taster_t && n.top_taster_share_t >= 0.5 && n.top_taster_share_t > n.top_country_share_t)
    .map(n => [n.cluster, { reviewer: n.top_taster_t, surname: n.top_taster_t.trim().split(/\s+/).pop(), share: n.top_taster_share_t }]));
  const styleOf = c => styleById.get(c) || null;
  return { points, nodes, nodeById, edges, shade, summary, topCountries, countryColor, adapter, lines, roads, districts, districtById, districtPoints, districtTauById, pointHits, styleOf };
};
