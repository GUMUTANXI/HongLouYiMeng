// 古建筑构件：曲面屋顶（庑殿/攒尖/悬山）、殿身、粉墙黛瓦、匾额、灯笼、假山、拱桥。
// 全部程序化生成；局部坐标 +z 为正面，+y 向上，单位米。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U } from '../engine/env.js';
import { canvasTex, rng, sweep } from '../engine/kit.js';

// ---------------------------------------------------------------- 材质
const matCache = new Map();
export function mat(key, make) {
  if (!matCache.has(key)) matCache.set(key, make());
  return matCache.get(key);
}
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });

export const M = {
  lacquer: () => mat('lacquer', () => std('#8e2b22', { roughness: 0.55 })),
  stone: () => mat('stone', () => std('#bdb5a5', { roughness: 0.95 })),
  stoneDark: () => mat('stoneDark', () => std('#8f897c', { roughness: 0.95 })),
  marble: () => mat('marble', () => std('#e9e5dc', { roughness: 0.7 })),
  plaster: () => mat('plaster', () => std('#efe8dc', { roughness: 0.95 })),
  wood: () => mat('wood', () => std('#6b4a32', { roughness: 0.8 })),
  gold: () => mat('gold', () => std('#d9a83a', { roughness: 0.35, metalness: 0.6 })),
  thatch: () => mat('thatch', () => std('#b59a62', { roughness: 1 })),
};

// 屋瓦：带瓦垄的贴图，顶面/底面用顶点色区分
function tileTex(color) {
  return canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = color; ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) {
      const g = ctx.createLinearGradient(x, 0, x + 16, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.28)'); g.addColorStop(0.35, 'rgba(255,255,255,0.10)'); g.addColorStop(0.7, 'rgba(0,0,0,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.3)');
      ctx.fillStyle = g; ctx.fillRect(x, 0, 16, h);
    }
    for (let y = 0; y < h; y += 8) { ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(0, y, w, 1); }
  }, { repeat: [1, 1] });
}
export function roofMat(color) {
  return mat('roof' + color, () => {
    const t = tileTex(color); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.7, metalness: 0.05, side: THREE.DoubleSide });
  });
}

// ---------------------------------------------------------------- 屋顶曲面
// 一片坡面：pt(s,t) 给出 xz，t=0 在脊、t=1 在檐；高度 = H(1-t)^k + 翼角起翘
function patch(pt, nS, nT, H, k, lift, cornerFn, uvScale = 0.5) {
  const top = [], bot = [], uv = [];
  for (let j = 0; j <= nT; j++) {
    const t = j / nT;
    for (let i = 0; i <= nS; i++) {
      const s = i / nS;
      const [x, z, u] = pt(s, t);
      const y = H * Math.pow(1 - t, k) + lift * Math.pow(t, 3) * Math.pow(cornerFn(s), 3);
      top.push(x, y, z); bot.push(x, y - 0.16 - 0.1 * (1 - t), z);
      uv.push(u * uvScale, t * 3);
    }
  }
  return { top, bot, uv, nS, nT };
}
function patchesToGeo(patches) {
  const geos = [];
  for (const p of patches) {
    for (const side of ['top', 'bot']) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p[side], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
      const idx = [], row = p.nS + 1;
      for (let j = 0; j < p.nT; j++) for (let i = 0; i < p.nS; i++) {
        const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
        if (side === 'top') idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
      }
      g.setIndex(idx);
      const n = p[side].length / 3, col = new Float32Array(n * 3);
      const cc = side === 'top' ? [1, 1, 1] : [0.32, 0.16, 0.12];
      for (let i = 0; i < n; i++) col.set(cc, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeVertexNormals();
      geos.push(g);
    }
    // 檐口封边
    const edge = [], idx = [], row = p.nS + 1, j = p.nT;
    for (let i = 0; i <= p.nS; i++) {
      const k = (j * row + i) * 3;
      edge.push(p.top[k], p.top[k + 1], p.top[k + 2], p.bot[k], p.bot[k + 1], p.bot[k + 2]);
    }
    for (let i = 0; i < p.nS; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(edge, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(edge.length / 3 * 2).fill(0), 2));
    const col = new Float32Array(edge.length); for (let i = 0; i < col.length; i += 3) col.set([0.25, 0.22, 0.22], i);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    geos.push(g);
  }
  return mergeGeometries(geos);
}
function tubeAlong(points, r = 0.09) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, Math.max(6, points.length * 2), r, 5, false);
}

/** 庑殿顶（四坡、翼角起翘）。w,d 为檐口范围 */
export function hipRoof(w, d, H, { lift = 0.9, k = 1.55, color = '#56585d', ridgeColor = '#3f4044' } = {}) {
  const A = w / 2, B = d / 2, R = Math.max(A - B, 0.3);
  const corner = (s) => Math.abs(2 * s - 1);
  const ps = [
    patch((s, t) => { const hx = R + t * (A - R); const x = (2 * s - 1) * hx; return [x, t * B, x]; }, 24, 10, H, k, lift, corner),
    patch((s, t) => { const hx = R + t * (A - R); const x = (1 - 2 * s) * hx; return [x, -t * B, x]; }, 24, 10, H, k, lift, corner),
    patch((s, t) => { const z = (1 - 2 * s) * t * B; return [R + t * (A - R), z, z]; }, 12, 10, H, k, lift, corner),
    patch((s, t) => { const z = (2 * s - 1) * t * B; return [-(R + t * (A - R)), z, z]; }, 12, 10, H, k, lift, corner),
  ];
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(patchesToGeo(ps), roofMat(color));
  mesh.castShadow = true; mesh.receiveShadow = true;
  group.add(mesh);
  // 正脊 + 垂脊 + 鸱吻
  const rm = mat('ridge' + ridgeColor, () => std(ridgeColor, { roughness: 0.6 }));
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(R * 2 + 0.4, 0.34, 0.34), rm);
  ridge.position.y = H + 0.12; ridge.castShadow = true; group.add(ridge);
  for (const sx of [-1, 1]) {
    const wen = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.7, 0.4), rm);
    wen.position.set(sx * (R + 0.2), H + 0.45, 0); wen.rotation.z = -sx * 0.25; group.add(wen);
    const curl = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.08, 6, 10, Math.PI * 1.3), rm);
    curl.position.set(sx * (R + 0.05), H + 0.78, 0); curl.rotation.y = Math.PI / 2; group.add(curl);
    for (const sz of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8, x = sx * (R + t * (A - R)), z = sz * t * B;
        pts.push([x, H * Math.pow(1 - t, k) + lift * Math.pow(t, 3) + 0.08, z]);
      }
      const hip = new THREE.Mesh(tubeAlong(pts, 0.1), rm); hip.castShadow = true; group.add(hip);
    }
  }
  return group;
}

/** 攒尖顶（多边形亭子）。r 为檐口外接圆半径 */
export function pyramidRoof(r, sides, H, { lift = 0.8, k = 1.6, color = '#56585d', ridgeColor = '#3f4044', finial = true } = {}) {
  const ps = [], corner = (s) => Math.abs(2 * s - 1);
  const P = (i) => { const a = (i / sides) * Math.PI * 2 + Math.PI / sides; return [Math.sin(a) * r, Math.cos(a) * r]; };
  for (let i = 0; i < sides; i++) {
    const [ax, az] = P(i), [bx, bz] = P(i + 1);
    ps.push(patch((s, t) => { const x = (ax + (bx - ax) * s) * t, z = (az + (bz - az) * s) * t; return [x, z, s * r]; }, 10, 9, H, k, lift, corner));
  }
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(patchesToGeo(ps), roofMat(color));
  mesh.castShadow = true; group.add(mesh);
  const rm = mat('ridge' + ridgeColor, () => std(ridgeColor, { roughness: 0.6 }));
  for (let i = 0; i < sides; i++) {
    const [ax, az] = P(i), pts = [];
    for (let j = 0; j <= 8; j++) { const t = j / 8; pts.push([ax * t, H * Math.pow(1 - t, k) + lift * Math.pow(t, 3) + 0.06, az * t]); }
    group.add(new THREE.Mesh(tubeAlong(pts, 0.08), rm));
  }
  if (finial) {
    const f = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.32, 0.05], [0.22, 0.3], [0.3, 0.5], [0.12, 0.8], [0, 0.95]].map(([x, y]) => new THREE.Vector2(x, y)), 12), M.gold());
    f.position.y = H - 0.05; group.add(f);
  }
  return group;
}

/** 悬山顶（两坡）；thatch=true 为茅草顶 */
export function gableRoof(w, d, H, { color = '#56585d', ridgeColor = '#3f4044', thatch = false } = {}) {
  const A = w / 2, B = d / 2, lift = thatch ? 0 : 0.35;
  const end = (s) => Math.abs(2 * s - 1);
  const ps = [
    patch((s, t) => { const x = (2 * s - 1) * A; return [x, t * B, x]; }, 16, 8, H, thatch ? 1.1 : 1.4, lift, end),
    patch((s, t) => { const x = (1 - 2 * s) * A; return [x, -t * B, x]; }, 16, 8, H, thatch ? 1.1 : 1.4, lift, end),
  ];
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(patchesToGeo(ps), thatch ? M.thatch() : roofMat(color));
  mesh.castShadow = true; group.add(mesh);
  if (!thatch) {
    const rm = mat('ridge' + ridgeColor, () => std(ridgeColor, { roughness: 0.6 }));
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.3, 0.3), rm); ridge.position.y = H + 0.1; group.add(ridge);
  } else {
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, w + 0.3, 8), M.thatch());
    ridge.rotation.z = Math.PI / 2; ridge.position.y = H + 0.05; group.add(ridge);
  }
  return group;
}

// ---------------------------------------------------------------- 殿身
function latticeTex(kind = 0) {
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f2e6cc'; ctx.fillRect(0, 0, w, h);               // 窗纸
    ctx.strokeStyle = '#6b2a1e'; ctx.lineWidth = 5;
    const panels = 4, pw = w / panels;
    for (let p = 0; p < panels; p++) {
      const x0 = p * pw;
      ctx.strokeRect(x0 + 3, 3, pw - 6, h - 6);
      ctx.lineWidth = 2.5;
      if (kind === 0) { // 方格
        for (let x = x0 + 12; x < x0 + pw - 6; x += 12) { ctx.beginPath(); ctx.moveTo(x, 10); ctx.lineTo(x, h * 0.66); ctx.stroke(); }
        for (let y = 12; y < h * 0.66; y += 12) { ctx.beginPath(); ctx.moveTo(x0 + 8, y); ctx.lineTo(x0 + pw - 8, y); ctx.stroke(); }
      } else {          // 冰裂纹
        const r = rng(p + 3);
        for (let i = 0; i < 26; i++) { ctx.beginPath(); ctx.moveTo(x0 + 8 + r() * (pw - 16), 10 + r() * h * 0.6); ctx.lineTo(x0 + 8 + r() * (pw - 16), 10 + r() * h * 0.6); ctx.stroke(); }
      }
      ctx.fillStyle = '#6b2a1e'; ctx.fillRect(x0 + 6, h * 0.68, pw - 12, h * 0.3);     // 裙板
      ctx.fillStyle = '#8c3a28'; ctx.fillRect(x0 + 14, h * 0.74, pw - 28, h * 0.18);
      ctx.lineWidth = 5;
    }
  });
}
function beamTex() {
  return canvasTex(256, 32, (ctx, w, h) => {
    ctx.fillStyle = '#2f6b6a'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#244c7a'; for (let x = 0; x < w; x += 64) ctx.fillRect(x + 8, 4, 30, h - 8);
    ctx.fillStyle = '#d9a83a'; for (let x = 0; x < w; x += 64) { ctx.beginPath(); ctx.arc(x + 50, h / 2, 6, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#e6d9b8'; ctx.fillRect(0, 0, w, 2); ctx.fillRect(0, h - 2, w, 2);
  }, { repeat: [1, 1] });
}
function litMaterial(tex) {
  // 格扇：夜里窗纸透出暖光
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, emissive: new THREE.Color('#ffb060'), emissiveMap: tex, emissiveIntensity: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = U.uNight;
    sh.fragmentShader = 'uniform float uNight;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       float paper = smoothstep(0.75, 0.9, emissiveColor.r);
       totalEmissiveRadiance = vec3(1.0, 0.62, 0.3) * paper * uNight * 3.2;`);
  };
  return m;
}

/**
 * 一座殿/堂/轩。opts: w,d 柱网尺寸；h 柱高；roof: 'hip'|'gable'|'pyramid'|'thatch'；roofColor；base 台基高；double 重檐
 */
export function hall(opts) {
  const { w = 10, d = 7, h = 3.4, roof = 'hip', roofColor = '#56585d', base = 0.6, double = false, lattice = 0,
    walls = true, porch = true, columnColor = null } = opts;
  const g = new THREE.Group();
  // 台基与踏步
  const plat = new THREE.Mesh(new THREE.BoxGeometry(w + 1.6, base, d + 1.6), M.stone());
  plat.position.y = base / 2; plat.castShadow = plat.receiveShadow = true; g.add(plat);
  const step = new THREE.Mesh(new THREE.BoxGeometry(Math.min(3.2, w * 0.4), base * 0.5, 0.9), M.stone());
  step.position.set(0, base * 0.25, d / 2 + 1.2); g.add(step);
  // 柱
  const colM = columnColor ? mat('col' + columnColor, () => std(columnColor, { roughness: 0.55 })) : M.lacquer();
  const colGeo = new THREE.CylinderGeometry(0.15, 0.17, h, 10);
  const nx = Math.max(2, Math.round(w / 3) + 1), nz = Math.max(2, Math.round(d / 3) + 1);
  const cols = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    if (i > 0 && i < nx - 1 && j > 0 && j < nz - 1) continue;
    cols.push([-w / 2 + (w * i) / (nx - 1), -d / 2 + (d * j) / (nz - 1)]);
  }
  const colMesh = new THREE.InstancedMesh(colGeo, colM, cols.length);
  cols.forEach(([x, z], i) => colMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, base + h / 2, z)));
  colMesh.castShadow = true; g.add(colMesh);
  // 额枋彩画
  const bt = beamTex(); bt.wrapS = THREE.RepeatWrapping; bt.repeat.set(w / 4, 1);
  const beamM = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.7 });
  for (const [bw, bd, bx, bz] of [[w + 0.3, 0.3, 0, d / 2], [w + 0.3, 0.3, 0, -d / 2], [0.3, d + 0.3, w / 2, 0], [0.3, d + 0.3, -w / 2, 0]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.45, bd), beamM);
    b.position.set(bx, base + h - 0.2, bz); g.add(b);
  }
  // 墙与格扇
  if (walls) {
    const inset = porch ? 0.9 : 0.15;
    const ww = w - inset * 2 + (porch ? 0.6 : 0), wd = d - inset * 2 + (porch ? 0.6 : 0);
    const lt = latticeTex(lattice); lt.wrapS = THREE.RepeatWrapping; lt.repeat.set(Math.max(1, Math.round(ww / 4)), 1);
    const lit = litMaterial(lt);
    const box = new THREE.Mesh(new THREE.BoxGeometry(ww, h - 0.4, wd), [M.plaster(), M.plaster(), M.wood(), M.wood(), lit, M.plaster()]);
    box.position.set(0, base + (h - 0.4) / 2, porch ? -0.3 : 0); box.castShadow = box.receiveShadow = true; g.add(box);
  }
  // 屋顶
  const ov = 1.3, top = base + h;
  let r;
  if (roof === 'hip') r = hipRoof(w + ov * 2, d + ov * 2, Math.min(w, d) * 0.36 + 0.6, { color: roofColor });
  else if (roof === 'gable') r = gableRoof(w + ov * 1.6, d + ov * 2, d * 0.34 + 0.5, { color: roofColor });
  else if (roof === 'thatch') r = gableRoof(w + 1.4, d + 1.8, d * 0.42 + 0.6, { thatch: true });
  r.position.y = top; r.userData.roof = true; g.add(r);
  if (double) {
    const r2 = hipRoof(w * 0.72 + ov * 2, d * 0.72 + ov * 2, Math.min(w, d) * 0.3 + 0.5, { color: roofColor });
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 1.6, d * 0.7), M.wood());
    upper.position.y = top + 1.4; upper.userData.roof = true; g.add(upper);
    r2.position.y = top + 2.2; r2.userData.roof = true; g.add(r2);
  }
  g.userData.footprint = [w + 1.6, d + 1.6];
  return g;
}

/** 亭子：sides 边形，r 柱圈半径 */
export function pavilion({ r = 2.4, sides = 6, h = 3, roofColor = '#56585d', base = 0.5, railing = true } = {}) {
  const g = new THREE.Group();
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.7, r + 0.8, base, sides), M.stone());
  plat.position.y = base / 2; plat.castShadow = plat.receiveShadow = true; g.add(plat);
  const colGeo = new THREE.CylinderGeometry(0.13, 0.15, h, 8);
  const colMesh = new THREE.InstancedMesh(colGeo, M.lacquer(), sides);
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / sides;
    colMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(Math.sin(a) * r, base + h / 2, Math.cos(a) * r));
  }
  colMesh.castShadow = true; g.add(colMesh);
  if (railing) {
    // 美人靠
    for (let i = 0; i < sides; i++) {
      if (i === 0) continue; // 留一面作入口
      const a0 = (i / sides) * Math.PI * 2 + Math.PI / sides, a1 = ((i + 1) / sides) * Math.PI * 2 + Math.PI / sides;
      const x0 = Math.sin(a0) * r, z0 = Math.cos(a0) * r, x1 = Math.sin(a1) * r, z1 = Math.cos(a1) * r;
      const len = Math.hypot(x1 - x0, z1 - z0);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.4), M.lacquer());
      seat.position.set((x0 + x1) / 2, base + 0.45, (z0 + z1) / 2); seat.rotation.y = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2;
      g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(len, 0.4, 0.05), M.lacquer());
      back.position.set((x0 + x1) / 2 * 1.04, base + 0.7, (z0 + z1) / 2 * 1.04); back.rotation.copy(seat.rotation); back.rotation.x = 0.25;
      g.add(back);
    }
  }
  const roof = pyramidRoof(r + 1.3, sides, sides <= 4 ? r * 0.5 + 0.5 : r * 0.75 + 0.5, { color: roofColor, lift: 0.9 });
  roof.position.y = base + h; roof.userData.roof = true; g.add(roof);
  return g;
}

// ---------------------------------------------------------------- 墙、门、匾
/** 粉墙黛瓦，沿闭合或开放路径；gaps: [[i, t0, t1]] 在第 i 段留出门洞（按比例） */
export function garden_wall(path, { closed = true, h = 2.6, thick = 0.45 } = {}) {
  const g = new THREE.Group();
  const body = sweep([[-thick / 2, 0], [-thick / 2, h], [thick / 2, h], [thick / 2, 0]], path, { closed, side: 1 });
  const wall = new THREE.Mesh(body, M.plaster()); wall.castShadow = wall.receiveShadow = true; g.add(wall);
  const cap = sweep([[-thick / 2 - 0.35, h - 0.05], [0, h + 0.42], [thick / 2 + 0.35, h - 0.05], [-thick / 2 - 0.35, h - 0.05]], path, { closed, side: 1 });
  const capM = mat('wallcap', () => std('#4a4b50', { roughness: 0.6, side: THREE.DoubleSide }));
  const c = new THREE.Mesh(cap, capM); c.castShadow = true; g.add(c);
  // 墙裙
  const skirt = sweep([[-thick / 2 - 0.02, 0], [-thick / 2 - 0.02, 0.5], [thick / 2 + 0.02, 0.5], [thick / 2 + 0.02, 0]], path, { closed, side: 1 });
  g.add(new THREE.Mesh(skirt, mat('wallskirt', () => std('#8a8478'))));
  return g;
}

let plaqueFontReady = false;
export function setPlaqueFontReady() { plaqueFontReady = true; }
/** 匾额：深色底、金字，竖排或横排 */
export function plaque(text, { w = 2.4, h = 0.8, vertical = false, bg = '#2b2420', fg = '#e2b65a' } = {}) {
  const tex = canvasTex(vertical ? 128 : 512, vertical ? 512 : 160, (ctx, cw, ch) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = fg; ctx.lineWidth = 6; ctx.strokeRect(8, 8, cw - 16, ch - 16);
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const font = plaqueFontReady ? '"MaShan"' : 'serif';
    if (vertical) {
      const n = text.length, fs = Math.min(100, (ch - 40) / n);
      ctx.font = `${fs}px ${font}`;
      [...text].forEach((c, i) => ctx.fillText(c, cw / 2, 20 + fs * (i + 0.5)));
    } else {
      const fs = Math.min(110, (cw - 40) / text.length);
      ctx.font = `${fs}px ${font}`;
      ctx.fillText(text, cw / 2, ch / 2 + 4);
    }
  });
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.2 });
  const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), [M.wood(), M.wood(), M.wood(), M.wood(), m, M.wood()]);
  return p;
}

/** 院门：门楼 + 匾 */
export function gateHouse(name, { w = 3.2, h = 2.8, roofColor = '#4a4b50' } = {}) {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, h, 8), M.lacquer());
    c.position.set(sx * w / 2, h / 2, 0); c.castShadow = true; g.add(c);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.35, 0.5), M.lacquer());
  lintel.position.y = h; g.add(lintel);
  const r = gableRoof(w + 1.8, 2.4, 0.9, { color: roofColor }); r.position.y = h + 0.15; g.add(r);
  if (name) {
    const p = plaque(name, { w: Math.min(w, 2.6), h: 0.62 }); p.position.set(0, h - 0.45, 0.3); g.add(p);
  }
  return g;
}

// ---------------------------------------------------------------- 灯笼
const lanternMat = () => mat('lantern', () => {
  const m = new THREE.MeshStandardMaterial({ color: '#c0392b', roughness: 0.6, emissive: new THREE.Color('#ff5a2a'), emissiveIntensity: 0.1 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = U.uNight;
    sh.fragmentShader = 'uniform float uNight;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance *= (0.6 + uNight * 22.0);');
  };
  return m;
});
export function lanternGeo() {
  const body = new THREE.SphereGeometry(0.32, 12, 8); body.scale(1, 1.2, 1);
  return body;
}
export function lanternMesh(count) {
  const m = new THREE.InstancedMesh(lanternGeo(), lanternMat(), count);
  m.userData.noAO = true;
  return m;
}

// ---------------------------------------------------------------- 假山石
export function rockGeo(seed = 1, size = 1.5, detail = 2) {
  const g = new THREE.IcosahedronGeometry(size, detail);
  const r = rng(seed), p = g.attributes.position, v = new THREE.Vector3();
  const off = [r() * 10, r() * 10, r() * 10];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 2.1 + off[0]) * Math.sin(v.y * 1.7 + off[1]) * Math.sin(v.z * 2.3 + off[2]);
    const hole = Math.sin(v.x * 4 + off[1]) * Math.sin(v.y * 4.4 + off[2]) > 0.6 ? 0.75 : 1;   // 太湖石的孔洞感
    v.multiplyScalar((1 + n * 0.35) * hole);
    v.y *= 1.3;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
export const rockMat = () => mat('rock', () => std('#7f8781', { roughness: 0.95, flatShading: false }));

// ---------------------------------------------------------------- 拱桥
export function bridgeMesh(b, { pavilionAt = null } = {}) {
  const g = new THREE.Group();
  const pts = b.pts, w = b.w;
  // 沿桥身采样中心线
  const samples = [];
  let acc = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 0.5);
    for (let i = (k === 0 ? 0 : 1); i <= n; i++) {
      const t = i / n, s = (acc + t * L) / b.len;
      samples.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, y: b.y0 + (b.y1 - b.y0) * s + b.arch * Math.sin(Math.PI * s), dx: (bx - ax) / L, dz: (bz - az) / L });
    }
    acc += L;
  }
  const pos = [], idx = [];
  samples.forEach((s, i) => {
    const nx = -s.dz * w / 2, nz = s.dx * w / 2;
    pos.push(s.x + nx, s.y + 0.08, s.z + nz, s.x - nx, s.y + 0.08, s.z - nz, s.x + nx, s.y - 0.5, s.z + nz, s.x - nx, s.y - 0.5, s.z - nz);
    if (i > 0) {
      const a = (i - 1) * 4, c = i * 4;
      idx.push(a, c, a + 1, a + 1, c, c + 1);            // 桥面
      idx.push(a + 2, a, c + 2, a, c, c + 2);            // 侧面
      idx.push(a + 1, a + 3, c + 1, a + 3, c + 3, c + 1);
      idx.push(a + 2, c + 2, a + 3, a + 3, c + 2, c + 3);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const deck = new THREE.Mesh(geo, mat('bridgeStone', () => std('#cfc8b8', { roughness: 0.9, side: THREE.DoubleSide })));
  deck.castShadow = deck.receiveShadow = true; g.add(deck);
  // 栏杆：望柱 + 寻杖
  const postGeo = new THREE.BoxGeometry(0.16, 0.75, 0.16);
  const posts = new THREE.InstancedMesh(postGeo, M.marble(), samples.length * 2);
  let n = 0;
  samples.forEach((s, i) => {
    if (i % 3 !== 0 && i !== samples.length - 1) return;
    for (const sd of [-1, 1]) {
      posts.setMatrixAt(n++, new THREE.Matrix4().makeTranslation(s.x - s.dz * sd * (w / 2 - 0.1), s.y + 0.45, s.z + s.dx * sd * (w / 2 - 0.1)));
    }
  });
  posts.count = n; posts.castShadow = true; g.add(posts);
  for (const sd of [-1, 1]) {
    const rail = samples.map((s) => [s.x - s.dz * sd * (w / 2 - 0.1), s.y + 0.7, s.z + s.dx * sd * (w / 2 - 0.1)]);
    g.add(new THREE.Mesh(tubeAlong(rail, 0.05), M.marble()));
  }
  if (pavilionAt) {
    const mid = samples[Math.floor(samples.length / 2)];
    const p = pavilion({ r: 1.9, sides: 4, h: 2.8, base: 0.1, railing: false });
    p.position.set(mid.x, mid.y + 0.05, mid.z); p.rotation.y = Math.atan2(mid.dx, mid.dz) + Math.PI / 4;
    g.add(p);
    const pl = plaque(pavilionAt, { w: 1.6, h: 0.5 }); pl.position.set(mid.x, mid.y + 2.55, mid.z);
    pl.rotation.y = Math.atan2(-mid.dz, mid.dx) + Math.PI; g.add(pl);
  }
  return g;
}
