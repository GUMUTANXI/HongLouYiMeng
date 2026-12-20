// 深秋植被：全部实例化，树冠带风摆（阴影同步）。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U } from '../engine/env.js';
import { rng } from '../engine/kit.js';
import { COMPOUNDS, EDGES, NODES, PLAZA } from './layout.js';
import { BRIDGES, fbm, groundH, lakeD, streamD } from './terrain.js';

// ---------------------------------------------------------------- 风摆材质
function windy(material, strength = 0.12, pivot = 1.5) {
  const patchVS = (sh) => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind;
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz;
      #else
        vec3 ip = vec3(0.0);
      #endif
      float hgt = max(position.y - ${pivot.toFixed(2)}, 0.0);
      float ph = ip.x * 0.37 + ip.z * 0.23;
      float sw = sin(uTime * 1.3 + ph) * 0.6 + sin(uTime * 2.7 + ph * 1.7) * 0.25;
      transformed.x += sw * hgt * ${strength.toFixed(3)} * (0.5 + uWind);
      transformed.z += cos(uTime * 1.1 + ph) * hgt * ${(strength * 0.6).toFixed(3)} * (0.5 + uWind);
    `);
  };
  material.onBeforeCompile = patchVS;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = patchVS;
  return { material, depth };
}

const lam = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true, ...o });

// ---------------------------------------------------------------- 几何体
function blob(r, detail = 1, seed = 1, squash = 0.85) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position, R = rng(seed);
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.85 + R() * 0.3), p.getY(i) * squash * (0.85 + R() * 0.3), p.getZ(i) * (0.85 + R() * 0.3));
  g.computeVertexNormals();
  return g;
}
function at(g, x, y, z, s = 1) { return g.clone().scale(s, s, s).translate(x, y, z); }

const TYPES = {
  maple: () => ({
    trunk: mergeGeometries([new THREE.CylinderGeometry(0.14, 0.24, 2.6, 6).translate(0, 1.3, 0),
      new THREE.CylinderGeometry(0.06, 0.1, 1.4, 5).rotateZ(0.7).translate(0.5, 2.6, 0)]),
    canopy: mergeGeometries([at(blob(1.5, 1, 1), 0, 3.6, 0), at(blob(1.1, 1, 2), 1.1, 3.2, 0.3), at(blob(1.0, 1, 3), -0.9, 3.4, -0.4), at(blob(0.9, 1, 4), 0.2, 4.4, 0.5)]),
    colors: ['#c2452d', '#d8632c', '#e39a3a', '#b8352a', '#cf7a2e'], pivot: 2.4,
  }),
  ginkgo: () => ({
    trunk: new THREE.CylinderGeometry(0.15, 0.25, 3.4, 6).translate(0, 1.7, 0),
    canopy: mergeGeometries([at(blob(1.4, 1, 5, 1.2), 0, 4.2, 0), at(blob(1.1, 1, 6), 0, 3.0, 0.2), at(blob(0.8, 1, 7, 1.3), 0, 5.4, 0)]),
    colors: ['#e9c23e', '#f0cf4f', '#dcb23a'], pivot: 2.6,
  }),
  willow: () => ({
    trunk: new THREE.CylinderGeometry(0.16, 0.28, 2.8, 6).rotateZ(0.12).translate(0.15, 1.4, 0),
    canopy: (() => {
      const parts = [];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2, b = blob(0.75, 1, 10 + i, 2.2);
        parts.push(b.translate(Math.cos(a) * 1.2, 2.6, Math.sin(a) * 1.2));
      }
      parts.push(at(blob(1.2, 1, 20, 0.8), 0, 3.6, 0));
      return mergeGeometries(parts);
    })(),
    colors: ['#a8ad58', '#b5b360', '#9aa452'], pivot: 3.2, strength: 0.2,
  }),
  pine: () => ({
    trunk: new THREE.CylinderGeometry(0.15, 0.25, 3, 6).translate(0, 1.5, 0),
    canopy: mergeGeometries([new THREE.ConeGeometry(1.8, 2, 7).translate(0, 2.6, 0), new THREE.ConeGeometry(1.4, 1.8, 7).translate(0, 3.6, 0), new THREE.ConeGeometry(0.9, 1.6, 7).translate(0, 4.6, 0)]),
    colors: ['#3f5a3a', '#4a6340', '#37503a'], pivot: 2.4, strength: 0.05,
  }),
  osmanthus: () => ({
    trunk: new THREE.CylinderGeometry(0.1, 0.16, 1.4, 6).translate(0, 0.7, 0),
    canopy: mergeGeometries([at(blob(1.2, 1, 30, 0.95), 0, 2.2, 0), at(blob(0.8, 1, 31), 0.5, 2.8, 0.2)]),
    colors: ['#4f6b3e', '#5a7442'], pivot: 1.3, speckle: '#e8c04a',
  }),
  begonia: () => ({
    trunk: new THREE.CylinderGeometry(0.09, 0.15, 1.8, 6).translate(0, 0.9, 0),
    canopy: mergeGeometries([at(blob(1.0, 1, 40), 0, 2.4, 0), at(blob(0.8, 1, 41), 0.6, 2.1, 0), at(blob(0.7, 1, 42), -0.5, 2.8, 0.3)]),
    colors: ['#8a6d3c', '#9a7a40'], pivot: 1.5, speckle: '#c0392b',
  }),
  plum: () => ({
    trunk: mergeGeometries([new THREE.CylinderGeometry(0.1, 0.18, 1.6, 5).rotateZ(0.3).translate(0.2, 0.8, 0),
      new THREE.CylinderGeometry(0.06, 0.1, 1.4, 5).rotateZ(-0.8).translate(-0.2, 1.9, 0), new THREE.CylinderGeometry(0.05, 0.08, 1.2, 5).rotateZ(0.6).translate(0.6, 2.1, 0.2)]),
    canopy: mergeGeometries([at(blob(0.7, 1, 50, 0.7), 0.4, 2.5, 0), at(blob(0.6, 1, 51, 0.7), -0.6, 2.5, 0.2)]),
    colors: ['#5d4a3a'], pivot: 1.6, speckle: '#d63a4a', speckleAmt: 0.55,
  }),
  peach: () => ({
    trunk: new THREE.CylinderGeometry(0.1, 0.16, 1.8, 6).rotateZ(0.1).translate(0, 0.9, 0),
    canopy: mergeGeometries([at(blob(1.1, 1, 60, 0.8), 0, 2.4, 0), at(blob(0.8, 1, 61), 0.6, 2.2, -0.3)]),
    colors: ['#b59a45', '#c4a24a', '#9d8f45'], pivot: 1.5,
  }),
  pear: () => ({
    trunk: new THREE.CylinderGeometry(0.12, 0.2, 2.4, 6).translate(0, 1.2, 0),
    canopy: mergeGeometries([at(blob(1.3, 1, 70, 1.1), 0, 3.2, 0), at(blob(0.9, 1, 71), 0.7, 2.7, 0)]),
    colors: ['#a5973e', '#b9a64a'], pivot: 2,
  }),
};

function speckled(g, colorHex, amt = 0.3, seed = 1, baseHex = '#ffffff') {
  const n = g.attributes.position.count, col = new Float32Array(n * 3), base = new THREE.Color(baseHex), sp = new THREE.Color(colorHex), R = rng(seed);
  for (let i = 0; i < n; i++) col.set((R() < amt ? sp : base).toArray(), i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

// ---------------------------------------------------------------- 竹、芭蕉、草、芦苇、荷、菊
function bambooGeos() {
  const stalk = new THREE.CylinderGeometry(0.05, 0.07, 7, 5, 6).translate(0, 3.5, 0);
  // 竹节
  const p = stalk.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (Math.abs((y % 1.15) - 0.05) < 0.08) { p.setX(i, p.getX(i) * 1.25); p.setZ(i, p.getZ(i) * 1.25); } }
  const leaves = [];
  const R = rng(90);
  for (let i = 0; i < 14; i++) {
    const l = new THREE.ConeGeometry(0.12, 0.9, 3).rotateZ(Math.PI / 2 + (R() - 0.5)).rotateY(R() * Math.PI * 2);
    l.scale(1, 0.25, 1).translate((R() - 0.5) * 0.9, 4.2 + R() * 3, (R() - 0.5) * 0.9);
    leaves.push(l);
  }
  return { stalk, leaves: mergeGeometries(leaves) };
}
function bananaGeo() {
  const parts = [new THREE.CylinderGeometry(0.12, 0.16, 1.4, 6).translate(0, 0.7, 0)];
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.PlaneGeometry(0.7, 2.2, 1, 4);
    const p = leaf.attributes.position;
    for (let k = 0; k < p.count; k++) { const y = p.getY(k); p.setZ(k, -Math.pow((y + 1.1) / 2.2, 2) * 0.9); }
    leaf.translate(0, 1.1, 0).rotateX(-0.7).rotateY((i / 6) * Math.PI * 2).translate(0, 1.3, 0);
    parts.push(leaf);
  }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}
function grassGeo() {
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const b = new THREE.ConeGeometry(0.05, 0.5 + (i % 3) * 0.15, 3).translate(0, 0.25, 0).rotateZ((i - 2) * 0.25).rotateY(i * 1.3);
    parts.push(b);
  }
  return mergeGeometries(parts);
}
function reedGeo() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const s = new THREE.CylinderGeometry(0.015, 0.025, 2.2, 3).translate(0, 1.1, 0).rotateZ((i - 1.5) * 0.12).rotateY(i * 1.7);
    const head = new THREE.SphereGeometry(0.12, 5, 4).scale(0.7, 2.2, 0.7).translate(0, 2.25, 0).rotateZ((i - 1.5) * 0.12).rotateY(i * 1.7);
    parts.push(s, head);
  }
  return mergeGeometries(parts);
}
function chrysanthemumGeo() {
  const pot = new THREE.LatheGeometry([[0.0, 0], [0.22, 0], [0.3, 0.35], [0.33, 0.4], [0, 0.4]].map(([x, y]) => new THREE.Vector2(x, y)), 10);
  const flowers = [];
  for (let i = 0; i < 7; i++) flowers.push(new THREE.IcosahedronGeometry(0.11, 0).translate(Math.cos(i) * 0.18, 0.62 + (i % 3) * 0.05, Math.sin(i) * 0.18));
  flowers.push(new THREE.IcosahedronGeometry(0.22, 0).scale(1, 0.6, 1).translate(0, 0.5, 0));
  return { pot, flowers: mergeGeometries(flowers) };
}

// ---------------------------------------------------------------- 放置
const PATH_SEGS = EDGES.map(([a, b]) => [NODES[a], NODES[b]]);
function nearPath(x, z, r) {
  for (const [A, B] of PATH_SEGS) {
    const vx = B[0] - A[0], vz = B[1] - A[1], L2 = vx * vx + vz * vz;
    const t = Math.max(0, Math.min(1, ((x - A[0]) * vx + (z - A[1]) * vz) / L2));
    if (Math.hypot(x - (A[0] + vx * t), z - (A[1] + vz * t)) < r) return true;
  }
  for (const b of BRIDGES) for (const p of b.pts) if (Math.hypot(x - p[0], z - p[1]) < r + 1) return true;
  return false;
}
function inCompound(x, z, margin = 2) {
  for (const c of Object.values(COMPOUNDS)) {
    if (Math.abs(x - c.x) < c.w / 2 + margin && Math.abs(z - c.z) < c.d / 2 + margin) return true;
  }
  return false;
}
export function freeSpot(x, z, { path = 2.2, comp = 2 } = {}) {
  return groundH(x, z) > 0.4 && !nearPath(x, z, path) && !inCompound(x, z, comp) && Math.abs(x) < 78 && z > -60 && z < 58
    && Math.hypot(x - PLAZA.x, z - PLAZA.z) > PLAZA.r + (comp > 1 ? 3 : 0);
}

export class Vegetation {
  constructor() {
    this.group = new THREE.Group();
    this.items = {};             // type -> [{x,z,s,rot}]
    for (const k of [...Object.keys(TYPES), 'bamboo', 'banana', 'grass', 'reed', 'lotus', 'chrys']) this.items[k] = [];
    this.colliders = [];         // 树干碰撞 [x,z,r]
  }
  add(type, x, z, s = 1, rot = Math.random() * 6.28) { this.items[type].push({ x, z, s, rot }); }

  scatter() {
    const R = rng(2024);
    // 湖边、溪边垂柳与芦苇
    for (let i = 0; i < 1600; i++) {
      const x = -70 + R() * 140, z = -56 + R() * 112;
      const ld = lakeD(x, z), sd = streamD(x, z);
      const bank = (ld > 1.0 && ld < 1.25) || (sd > 0.6 && sd < 3.2);
      if (!bank) continue;
      if (groundH(x, z) < 0.25) { if (R() < 0.35 && groundH(x, z) > -0.35) this.add('reed', x, z, 0.8 + R() * 0.5); continue; }
      if (!freeSpot(x, z, { path: 2.4 })) continue;
      if (R() < 0.06) this.add('willow', x, z, 0.9 + R() * 0.35);
      else if (R() < 0.3) this.add('reed', x, z, 0.8 + R() * 0.4);
    }
    // 园中树木
    for (let i = 0; i < 2600; i++) {
      const x = -78 + R() * 156, z = -60 + R() * 118;
      if (!freeSpot(x, z, { path: 2.6, comp: 2.5 })) continue;
      const h = groundH(x, z), n = fbm(x * 0.04 + 3, z * 0.04);
      const edge = Math.max(Math.abs(x) / 80, (z + 60) / 120 < 0.12 ? 1 : 0);
      const dens = 0.04 + n * 0.08 + (h > 2 ? 0.12 : 0) + edge * 0.06;
      if (R() > dens) continue;
      const roll = R();
      let t = 'maple';
      if (h > 3.5) t = roll < 0.6 ? 'pine' : 'maple';
      else if (roll < 0.4) t = 'maple';
      else if (roll < 0.55) t = 'ginkgo';
      else if (roll < 0.7) t = 'pine';
      else if (roll < 0.8) t = 'osmanthus';
      else if (roll < 0.9) t = 'peach';
      else t = 'pear';
      this.add(t, x, z, 0.85 + R() * 0.45);
    }
    // 草丛
    for (let i = 0; i < 16000 && this.items.grass.length < 3000; i++) {
      const x = -79 + R() * 158, z = -61 + R() * 120;
      if (!freeSpot(x, z, { path: 1.4, comp: 0.5 })) continue;
      this.add('grass', x, z, 0.7 + R() * 0.8);
    }
    // 湖中残荷
    for (let i = 0; i < 600 && this.items.lotus.length < 90; i++) {
      const x = -14 + R() * 40, z = -18 + R() * 24;
      const ld = lakeD(x, z);
      if (ld > 0.92 || ld < 0.3 || fbm(x * 0.12, z * 0.12) < 0.42) continue;
      this.add('lotus', x, z, 0.6 + R() * 0.7);
    }
  }

  build() {
    const g = this.group;
    for (const [type, def] of Object.entries(TYPES)) {
      const list = this.items[type];
      if (!list.length) continue;
      const d = def();
      const trunkM = lam('#5a4232');
      const trunk = new THREE.InstancedMesh(d.trunk, trunkM, list.length);
      let canopyGeo = d.canopy;
      if (d.speckle) speckled(canopyGeo, d.speckle, d.speckleAmt ?? 0.25, type.length, d.colors[0]);
      const cm = lam('#ffffff', { vertexColors: !!d.speckle });
      const { material, depth } = windy(cm, d.strength ?? 0.1, d.pivot);
      const canopy = new THREE.InstancedMesh(canopyGeo, material, list.length);
      canopy.customDepthMaterial = depth;
      const c = new THREE.Color();
      const R = rng(type.length * 31);
      list.forEach((it, i) => {
        const y = groundH(it.x, it.z) - 0.1;
        const m = new THREE.Matrix4().compose(new THREE.Vector3(it.x, y, it.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.rot), new THREE.Vector3(it.s * 1.45, it.s * 1.45 * (0.9 + R() * 0.25), it.s * 1.45));
        trunk.setMatrixAt(i, m); canopy.setMatrixAt(i, m);
        if (d.speckle) c.setScalar(0.88 + R() * 0.2); else c.set(d.colors[Math.floor(R() * d.colors.length)]).multiplyScalar(0.9 + R() * 0.2);
        canopy.setColorAt(i, c);
        this.colliders.push([it.x, it.z, 0.45 * it.s]);
      });
      trunk.castShadow = canopy.castShadow = true; trunk.receiveShadow = canopy.receiveShadow = true;
      g.add(trunk, canopy);
    }
    // 竹
    if (this.items.bamboo.length) {
      const { stalk, leaves } = bambooGeos();
      const sm = windy(lam('#ffffff'), 0.05, 1);
      const lm = windy(lam('#6f8f44', { side: THREE.DoubleSide }), 0.06, 1);
      const S = new THREE.InstancedMesh(stalk, sm.material, this.items.bamboo.length);
      const L = new THREE.InstancedMesh(leaves, lm.material, this.items.bamboo.length);
      S.customDepthMaterial = sm.depth; L.customDepthMaterial = lm.depth;
      const c = new THREE.Color();
      this.items.bamboo.forEach((it, i) => {
        const m = new THREE.Matrix4().compose(new THREE.Vector3(it.x, groundH(it.x, it.z) - 0.1, it.z), new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.random() - 0.5) * 0.08, it.rot, (Math.random() - 0.5) * 0.08)), new THREE.Vector3(it.s, it.s, it.s));
        S.setMatrixAt(i, m); L.setMatrixAt(i, m);
        S.setColorAt(i, c.set('#88a457').multiplyScalar(0.85 + Math.random() * 0.25));
      });
      S.castShadow = L.castShadow = true;
      g.add(S, L);
    }
    // 芭蕉
    if (this.items.banana.length) {
      const w = windy(lam('#ffffff', { side: THREE.DoubleSide, flatShading: false }), 0.08, 1.2);
      const B = new THREE.InstancedMesh(bananaGeo(), w.material, this.items.banana.length);
      B.customDepthMaterial = w.depth;
      const c = new THREE.Color();
      this.items.banana.forEach((it, i) => {
        B.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(it.x, groundH(it.x, it.z), it.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.rot), new THREE.Vector3(it.s, it.s, it.s)));
        B.setColorAt(i, c.set(i % 3 ? '#7aa046' : '#9a9a48'));
      });
      B.castShadow = true; g.add(B);
    }
    // 草
    if (this.items.grass.length) {
      const w = windy(lam('#ffffff', { flatShading: false }), 0.25, 0);
      const G = new THREE.InstancedMesh(grassGeo(), w.material, this.items.grass.length);
      const c = new THREE.Color();
      this.items.grass.forEach((it, i) => {
        G.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(it.x, groundH(it.x, it.z) - 0.05, it.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.rot), new THREE.Vector3(it.s, it.s, it.s)));
        G.setColorAt(i, c.setHSL(0.14 + Math.random() * 0.08, 0.38 + Math.random() * 0.2, 0.16 + Math.random() * 0.08));
      });
      G.receiveShadow = true; G.userData.noAO = true; g.add(G);
    }
    // 芦苇
    if (this.items.reed.length) {
      const w = windy(lam('#c8b98a'), 0.12, 0.5);
      const Rd = new THREE.InstancedMesh(reedGeo(), w.material, this.items.reed.length);
      this.items.reed.forEach((it, i) => Rd.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(it.x, Math.max(groundH(it.x, it.z), -0.5), it.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.rot), new THREE.Vector3(it.s, it.s, it.s))));
      Rd.castShadow = true; g.add(Rd);
    }
    // 残荷：荷叶 + 枯茎
    if (this.items.lotus.length) {
      const pad = new THREE.CircleGeometry(0.7, 10, 0.3, Math.PI * 2 - 0.3).rotateX(-Math.PI / 2);
      const pp = pad.attributes.position;
      for (let i = 0; i < pp.count; i++) pp.setY(i, Math.hypot(pp.getX(i), pp.getZ(i)) * 0.12);
      const stem = mergeGeometries([new THREE.CylinderGeometry(0.02, 0.02, 1.1, 3).translate(0, 0.55, 0),
        new THREE.ConeGeometry(0.12, 0.14, 8).rotateX(Math.PI).translate(0, 1.1, 0)]);
      const P = new THREE.InstancedMesh(pad, lam('#ffffff', { side: THREE.DoubleSide }), this.items.lotus.length);
      const S = new THREE.InstancedMesh(stem, lam('#6b5a3a'), this.items.lotus.length);
      const c = new THREE.Color();
      this.items.lotus.forEach((it, i) => {
        const m = new THREE.Matrix4().compose(new THREE.Vector3(it.x, 0.03, it.z), new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.random() - 0.5) * 0.3, it.rot, (Math.random() - 0.5) * 0.3)), new THREE.Vector3(it.s, it.s, it.s));
        P.setMatrixAt(i, m); S.setMatrixAt(i, m);
        P.setColorAt(i, c.set(['#7d7a45', '#8a6f3c', '#6f7a48', '#9a7a42'][i % 4]));
      });
      P.receiveShadow = true; P.userData.noAO = true; g.add(P, S);
    }
    // 菊花盆
    if (this.items.chrys.length) {
      const { pot, flowers } = chrysanthemumGeo();
      const Pm = new THREE.InstancedMesh(pot, lam('#6a4a3a', { flatShading: false }), this.items.chrys.length);
      const Fm = new THREE.InstancedMesh(flowers, lam('#ffffff'), this.items.chrys.length);
      const c = new THREE.Color();
      this.items.chrys.forEach((it, i) => {
        const m = new THREE.Matrix4().compose(new THREE.Vector3(it.x, it.y ?? groundH(it.x, it.z), it.z), new THREE.Quaternion(), new THREE.Vector3(it.s, it.s, it.s));
        Pm.setMatrixAt(i, m); Fm.setMatrixAt(i, m);
        Fm.setColorAt(i, c.set(['#f2c230', '#f4efe0', '#b05cc0', '#e08030', '#f3d36a'][i % 5]));
      });
      Pm.castShadow = Fm.castShadow = true; g.add(Pm, Fm);
    }
    return g;
  }
}
