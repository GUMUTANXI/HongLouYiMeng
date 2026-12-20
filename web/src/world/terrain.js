// 地形、水面、石子路、拱桥，以及人物用的「可行走高度」。
import * as THREE from 'three';
import { U } from '../engine/env.js';
import { canvasTex, rng } from '../engine/kit.js';
import { BOUNDS, COMPOUNDS, EDGES, GROUND, HILLS, LAKE, NODES, STREAMS, WATER_LEVEL } from './layout.js';

const sstep = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- 噪声
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
export function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return lerp(lerp(hash(ix, iz), hash(ix + 1, iz), u), lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), u), v);
}
export const fbm = (x, z) => noise(x, z) * 0.5 + noise(x * 2.1 + 5, z * 2.1 + 3) * 0.3 + noise(x * 4.3 + 9, z * 4.3 + 1) * 0.2;

// ---------------------------------------------------------------- 水系距离
export function lakeD(x, z) { const dx = (x - LAKE.cx) / LAKE.rx, dz = (z - LAKE.cz) / LAKE.rz; return Math.sqrt(dx * dx + dz * dz); }
function segDist(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az, wx = px - ax, wz = pz - az;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / (vx * vx + vz * vz || 1)));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}
export function streamD(x, z) {
  let best = 1e9;
  for (const s of STREAMS) {
    for (let i = 0; i < s.pts.length - 1; i++) {
      const d = segDist(x, z, ...s.pts[i], ...s.pts[i + 1]) - s.w + noise(x * 0.3, z * 0.3) * 0.6;
      if (d < best) best = d;
    }
  }
  return best;
}

// ---------------------------------------------------------------- 空中楼阁：岛缘（带噪声的圆角矩形），外面是山崖与云海
export const ISLAND = { hx: 87, hz: 69, cz: -1, r: 12, waterfall: [-88.5, 55] };
/** 到岛缘的有向距离：<0 在岛上，>0 在崖外 */
export function islandD(x, z) {
  const qx = Math.abs(x) - (ISLAND.hx - ISLAND.r), qz = Math.abs(z - ISLAND.cz) - (ISLAND.hz - ISLAND.r);
  const d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - ISLAND.r;
  return d + (noise(x * 0.07, z * 0.07) - 0.5) * 7;
}
/** 画面上的地面高度（含崖外陡降），仅用于渲染和粒子 */
export function visualH(x, z) {
  const d = islandD(x, z);
  return d > 0 ? groundH(x, z) - Math.min(d * 5 + d * d * 0.6, 48) : groundH(x, z);
}

// 建筑地基：院落/楼阁处压平
const FLATS = Object.entries(COMPOUNDS)
  .filter(([, c]) => !['waterpavilion', 'waterhall'].includes(c.type))
  .map(([name, c]) => ({ name, x: c.x, z: c.z, hw: c.w / 2 + 2.5, hd: c.d / 2 + 2.5, y: null }));

function rawH(x, z) {
  let h = GROUND + (fbm(x * 0.05, z * 0.05) - 0.5) * 0.7;
  for (const k of HILLS) { const d2 = ((x - k.x) ** 2 + (z - k.z) ** 2) / (k.r * k.r); h += k.h * Math.exp(-d2 * 1.6) * (0.85 + noise(x * 0.2, z * 0.2) * 0.3); }
  return h;
}
for (const f of FLATS) f.y = rawH(f.x, f.z) + 0.15;

export function groundH(x, z) {
  let h = rawH(x, z);
  for (const f of FLATS) {
    const dx = Math.max(Math.abs(x - f.x) - f.hw, 0), dz = Math.max(Math.abs(z - f.z) - f.hd, 0);
    const d = Math.hypot(dx, dz);
    if (d < 6) h = lerp(f.y, h, sstep(0, 6, d));
  }
  const ld = lakeD(x, z);
  if (ld < 1.25) h = lerp(-1.5 + ld * 0.6, h, sstep(0.88, 1.12, ld));
  const sd = streamD(x, z);
  if (sd < 3) h = lerp(-0.9, h, sstep(-1.2, 2.2, sd));
  return h;
}
export const flatY = (name) => FLATS.find((f) => f.name === name)?.y ?? GROUND;

// ---------------------------------------------------------------- 桥与平台（可行走的「甲板」）
export const BRIDGES = [];    // {pts:[[x,z]...], w, y0, y1, arch, len}
export const DECKS = [];      // {x,z,w,d,rot,y}

function buildBridges() {
  // 逐条边采样，找出跨水的段；在同一节点相接的段合并为一座桥
  const runs = [];
  for (const [a, b] of EDGES) {
    const A = NODES[a], B = NODES[b], len = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const n = Math.ceil(len / 0.5);
    let start = null, minH = 9;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = lerp(A[0], B[0], t), z = lerp(A[1], B[1], t);
      const gh = groundH(x, z), wet = gh < 0.12;
      if (wet && start === null) { start = Math.max(0, t - 1.6 / len); minH = 9; }
      if (wet) minH = Math.min(minH, gh);
      if ((!wet || i === n) && start !== null) {
        const end = wet ? 1 : Math.min(1, t + 1.6 / len);
        if (minH < -0.3) runs.push({ a, b, pts: [[lerp(A[0], B[0], start), lerp(A[1], B[1], start)], [lerp(A[0], B[0], end), lerp(A[1], B[1], end)]],
          openA: start === 0, openB: end === 1 });
        start = null;
      }
    }
  }
  // 合并：一段在节点 N 结束（openB），另一段从 N 开始（openA）
  const used = new Set();
  for (let i = 0; i < runs.length; i++) {
    if (used.has(i)) continue;
    let pts = runs[i].pts.slice();
    used.add(i);
    let merged = true;
    while (merged) {
      merged = false;
      for (let j = 0; j < runs.length; j++) {
        if (used.has(j)) continue;
        const r = runs[j], last = pts[pts.length - 1], first = pts[0];
        const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.3;
        if (near(last, r.pts[0])) { pts = pts.concat([r.pts[1]]); used.add(j); merged = true; }
        else if (near(last, r.pts[1])) { pts = pts.concat([r.pts[0]]); used.add(j); merged = true; }
        else if (near(first, r.pts[1])) { pts = [r.pts[0]].concat(pts); used.add(j); merged = true; }
        else if (near(first, r.pts[0])) { pts = [r.pts[1]].concat(pts); used.add(j); merged = true; }
      }
    }
    let len = 0;
    for (let k = 0; k < pts.length - 1; k++) len += Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]);
    const y0 = Math.max(groundH(...pts[0]), 0.35), y1 = Math.max(groundH(...pts[pts.length - 1]), 0.35);
    BRIDGES.push({ pts, len, w: 2.6, y0, y1, arch: Math.min(0.5 + len * 0.07, 1.6) });
  }
}
buildBridges();

function bridgeAt(x, z) {
  let best = null;
  for (const b of BRIDGES) {
    let acc = 0;
    for (let k = 0; k < b.pts.length - 1; k++) {
      const [ax, az] = b.pts[k], [bx, bz] = b.pts[k + 1];
      const vx = bx - ax, vz = bz - az, L = Math.hypot(vx, vz);
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (L * L)));
      const d = Math.hypot(x - (ax + vx * t), z - (az + vz * t));
      if (d < b.w / 2 + 0.05) {
        const s = (acc + t * L) / b.len;
        const y = lerp(b.y0, b.y1, s) + b.arch * Math.sin(Math.PI * s);
        if (!best || y > best) best = y;
      }
      acc += L;
    }
  }
  return best;
}
function deckAt(x, z) {
  for (const d of DECKS) {
    const c = Math.cos(-d.rot), s = Math.sin(-d.rot), lx = (x - d.x) * c - (z - d.z) * s, lz = (x - d.x) * s + (z - d.z) * c;
    if (Math.abs(lx) <= d.w / 2 && Math.abs(lz) <= d.d / 2) return d.y;
  }
  return null;
}
/** 可行走高度；返回 null 表示是水面或园外 */
export function walkH(x, z) {
  if (x < BOUNDS.x0 + 1 || x > BOUNDS.x1 - 1 || z < BOUNDS.z0 + 1 || z > BOUNDS.z1 - 0.5) return null;
  const b = bridgeAt(x, z), d = deckAt(x, z), g = groundH(x, z);
  const top = Math.max(b ?? -9, d ?? -9);
  if (top > -9) return Math.max(top, g);
  return g > WATER_LEVEL + 0.12 ? g : null;
}

// ---------------------------------------------------------------- 地形网格
export function buildTerrain() {
  const W = 210, D = 180, seg = 1;
  const g = new THREE.PlaneGeometry(W, D, W / seg, D / seg);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, ISLAND.cz);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  const c = new THREE.Color(), grassA = new THREE.Color('#8f8a3e'), grassB = new THREE.Color('#6f7f3c'), grassC = new THREE.Color('#a8803a');
  const mud = new THREE.Color('#7b6c4e'), hill = new THREE.Color('#6f7d4c'), rock = new THREE.Color('#6a5e50'), rockDark = new THREE.Color('#3e3833');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = groundH(x, z), d = islandD(x, z);
    pos.setY(i, visualH(x, z));
    const n = fbm(x * 0.08, z * 0.08), n2 = noise(x * 0.5, z * 0.5);
    c.copy(grassA).lerp(grassB, sstep(0.35, 0.7, n)).lerp(grassC, sstep(0.62, 0.85, fbm(x * 0.03 + 7, z * 0.03)) * 0.7);
    c.multiplyScalar(0.92 + n2 * 0.14);
    if (h > 2.2) c.lerp(hill, sstep(2.2, 6, h) * 0.6);
    if (h < 0.55) c.lerp(mud, sstep(0.55, 0.05, h));
    if (d > -2.5) c.lerp(rock, sstep(-2.5, 0.6, d));                 // 崖边：草渐变为岩
    if (d > 0) c.lerp(rockDark, sstep(0, 6, d) * 0.8);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}

// ---------------------------------------------------------------- 水面
export function buildWater() {
  const x0 = -60, x1 = 70, z0 = -30, z1 = 62;
  const g = new THREE.PlaneGeometry(x1 - x0 + 40, z1 - z0 + 10, (x1 - x0 + 40), (z1 - z0 + 10));
  g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2 - 8, 0, (z0 + z1) / 2 - 2);
  const pos = g.attributes.position, depth = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    depth[i] = islandD(x, z) > -0.4 ? -1 : WATER_LEVEL - groundH(x, z);   // 水在崖边截止（之后是瀑布）
  }
  g.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, fog: true, depthWrite: false,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() },
      uSky: { value: new THREE.Color('#c9d3d8') }, uNight: { value: 0 }, uDream: { value: 0 },
    }]),
    vertexShader: `
      attribute float depth; varying float vDepth; varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vDepth = depth; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz;
        vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float uTime, uNight, uDream; uniform vec3 uSun, uSunC, uSky; varying float vDepth; varying vec3 vW;
      #include <fog_pars_fragment>
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
        return mix(mix(h(i),h(i+vec2(1,0)),u.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x), u.y); }
      float wav(vec2 p){ return n(p*0.35 + vec2(uTime*0.05, uTime*0.03))*0.6 + n(p*0.9 - vec2(uTime*0.08, -uTime*0.06))*0.4; }
      void main(){
        if (vDepth < -0.02) discard;
        vec2 p = vW.xz; float e = 0.15;
        float a = wav(p), bx = wav(p + vec2(e,0.0)), bz = wav(p + vec2(0.0,e));
        vec3 N = normalize(vec3((a-bx)*2.2, 1.0, (a-bz)*2.2));
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 shallow = vec3(0.42, 0.56, 0.48), deep = vec3(0.10, 0.25, 0.28);
        vec3 col = mix(shallow, deep, smoothstep(0.0, 1.3, vDepth));
        vec3 sky = mix(uSky, vec3(0.95,0.95,1.0), 0.25);
        col = mix(col, sky, 0.25 + fres * 0.55);
        col *= mix(1.0, 0.2, uNight);
        float spec = pow(max(dot(reflect(-normalize(uSun), N), V), 0.0), 180.0);
        col += uSunC * spec * 1.6 * (1.0 - uNight * 0.9);
        // 夜里一道月影
        col += vec3(0.8,0.8,0.7) * pow(max(dot(reflect(normalize(vec3(0.4,-0.55,0.7)), N), V), 0.0), 90.0) * uNight * 0.22;
        float shore = 1.0 - smoothstep(0.0, 0.22, vDepth);
        col = mix(col, vec3(0.85,0.86,0.78), shore * 0.35 * (0.6 + 0.4*n(p*3.0 + uTime*0.3)));
        col = mix(col, col * vec3(1.1,0.95,1.15) + vec3(0.06,0.02,0.08), uDream);
        gl_FragColor = vec4(col, smoothstep(-0.02, 0.12, vDepth) * 0.92);
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.position.y = WATER_LEVEL;
  mesh.renderOrder = 1;
  mesh.userData.noAO = true;
  mesh.name = 'water';
  mesh.onBeforeRender = (renderer, scene) => {
    if (scene.fog) m.uniforms.uSky.value.copy(scene.fog.color);
    m.uniforms.uTime.value = U.uTime.value;
    m.uniforms.uSun.value.copy(U.uSunDir.value);
    m.uniforms.uNight.value = U.uNight.value;
    m.uniforms.uDream.value = U.uDream.value;
  };
  return mesh;
}

// ---------------------------------------------------------------- 石子路
function pathTexture() {
  return canvasTex(256, 256, (ctx, w, h) => {
    const r = rng(7);
    ctx.fillStyle = '#9a8f78'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      const x = r() * w, y = r() * h, s = 5 + r() * 12;
      const l = 46 + r() * 18;
      ctx.fillStyle = `hsl(${30 + r() * 20}, ${8 + r() * 14}%, ${l}%)`;
      ctx.beginPath(); ctx.ellipse(x, y, s, s * (0.6 + r() * 0.4), r() * 3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(90,80,60,0.25)'; ctx.lineWidth = 1; ctx.stroke();
    }
    // 两侧镶边
    ctx.fillStyle = 'rgba(110,100,80,0.55)'; ctx.fillRect(0, 0, 14, h); ctx.fillRect(w - 14, 0, 14, h);
  }, { repeat: [1, 1] });
}

export function buildPaths() {
  const pos = [], uv = [], idx = [];
  const W = 1.9;
  for (const [a, b] of EDGES) {
    const A = NODES[a], B = NODES[b], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const dx = (B[0] - A[0]) / L, dz = (B[1] - A[1]) / L, nx = -dz * W / 2, nz = dx * W / 2;
    const n = Math.ceil(L / 0.8);
    let v = 0;
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = lerp(A[0], B[0], t), z = lerp(A[1], B[1], t);
      const y1 = groundH(x + nx, z + nz), y2 = groundH(x - nx, z - nz);
      pos.push(x + nx, Math.max(y1, -0.4) + 0.05, z + nz, x - nx, Math.max(y2, -0.4) + 0.05, z - nz);
      uv.push(0, v, 1, v);
      v += L / n / W;
    }
    for (let i = 0; i < n; i++) {
      const k = base + i * 2;
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const tex = pathTexture();
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2 });
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.name = 'paths';
  return mesh;
}
