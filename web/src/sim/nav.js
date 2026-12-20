// 路网寻路：Dijkstra（节点很少，足够快）。
import { EDGES, LAKE, NODES, STANDS, STAND_NODE } from '../world/layout.js';

const adj = new Map();
for (const k of Object.keys(NODES)) adj.set(k, []);
for (const [a, b] of EDGES) {
  const d = Math.hypot(NODES[a][0] - NODES[b][0], NODES[a][1] - NODES[b][1]);
  adj.get(a).push([b, d]); adj.get(b).push([a, d]);
}

export function nearestNode(x, z) {
  let best = null, bd = 1e9;
  for (const [k, [nx, nz]] of Object.entries(NODES)) {
    const d = Math.hypot(nx - x, nz - z);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

function dijkstra(from, to) {
  const dist = new Map([[from, 0]]), prev = new Map(), done = new Set();
  while (true) {
    let u = null, ud = 1e9;
    for (const [k, d] of dist) if (!done.has(k) && d < ud) { u = k; ud = d; }
    if (u === null) return null;
    if (u === to) break;
    done.add(u);
    for (const [v, w] of adj.get(u)) {
      const nd = ud + w;
      if (nd < (dist.get(v) ?? 1e9)) { dist.set(v, nd); prev.set(v, u); }
    }
  }
  const path = [to];
  while (path[0] !== from) path.unshift(prev.get(path[0]));
  return path;
}

/** 从 (x,z) 走到某地点：返回世界坐标点列 */
export function routeTo(x, z, place, jitter = 1.2) {
  const target = STANDS[place];
  if (!target) return [];
  const goalNode = STAND_NODE[place] || nearestNode(...target);
  const startNode = nearestNode(x, z);
  const ids = dijkstra(startNode, goalNode) || [goalNode];
  const pts = ids.map((id) => [...NODES[id]]);
  // 如果起点比第一个节点更靠近第二个节点，跳过第一个
  if (pts.length > 1) {
    const d01 = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
    const ds1 = Math.hypot(pts[1][0] - x, pts[1][1] - z);
    if (ds1 < d01) pts.shift();
  }
  const a = Math.random() * Math.PI * 2, r = Math.random() * jitter;
  pts.push([target[0] + Math.cos(a) * r, target[1] + Math.sin(a) * r]);
  return pts;
}

/** 任意点到任意点：沿路网 */
export function routePoint(x0, z0, x, z) {
  const a = nearestNode(x0, z0), b = nearestNode(x, z);
  const ids = dijkstra(a, b) || [b];
  const pts = ids.map((id) => [...NODES[id]]);
  if (pts.length > 1 && Math.hypot(pts[1][0] - x0, pts[1][1] - z0) < Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])) pts.shift();
  pts.push([x, z]);
  return pts;
}

/** 两地点之间沿路的大致距离 */
// 太虚幻境里的地名是浮岛上的相对坐标，园中位置不能落到它们头上
const DREAM_PLACES = new Set(['太虚幻境', '薄命司', '孽海情天']);
export function placeOf(x, z) {
  // 湖上（桥、水榭之间）一律算沁芳池
  if (((x - LAKE.cx) / (LAKE.rx * 1.1)) ** 2 + ((z - LAKE.cz) / (LAKE.rz * 1.1)) ** 2 < 1) {
    let near = null, nd = 6;
    for (const k of ['藕香榭', '凹晶馆', '紫菱洲']) { const d = Math.hypot(STANDS[k][0] - x, STANDS[k][1] - z); if (d < nd) { nd = d; near = k; } }
    return near ? { place: near, dist: nd } : { place: '沁芳池', dist: 0 };
  }
  let best = null, bd = 1e9;
  for (const [k, p] of Object.entries(STANDS)) {
    if (DREAM_PLACES.has(k)) continue;
    const d = Math.hypot(p[0] - x, p[1] - z);
    if (d < bd) { bd = d; best = k; }
  }
  return { place: best, dist: bd };
}
