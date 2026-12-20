// 把构件组装成大观园各处：院落、庙庵、田庄、水榭、楼阁、正门、假山、花冢、园墙、园外屋宇、灯笼。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTex, rng } from '../engine/kit.js';
import {
  bridgeMesh, garden_wall, gateHouse, gableRoof, hall, hipRoof, lanternMesh, M, mat, pavilion, plaque, rockGeo, rockMat,
} from './architecture.js';
import { BOUNDS, COMPOUNDS, EDGES, NODES, PLAZA } from './layout.js';
import { BRIDGES, DECKS, flatY, groundH } from './terrain.js';

const FACING = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };

export const COLLIDERS = [];   // {x,z,hw,hd,rot} 矩形 或 {x,z,r} 圆
const lanterns = [];           // 世界坐标 [x,y,z]
const poles = [];

function brickTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#a49c8c'; ctx.fillRect(0, 0, w, h);
    const R = rng(11);
    for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) {
      ctx.fillStyle = `hsl(35, 8%, ${58 + R() * 10}%)`; ctx.fillRect(x + 1, y + 1, 30, 30);
    }
  });
}
function addRectCollider(group, lx, lz, hw, hd) {
  const v = new THREE.Vector3(lx, 0, lz).applyMatrix4(group.matrixWorld);
  COLLIDERS.push({ x: v.x, z: v.z, hw, hd, rot: group.rotation.y });
}
function worldPt(group, x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(group.matrixWorld).toArray(); }

// ---------------------------------------------------------------- 院落
function courtyard(name, c, veg) {
  const g = new THREE.Group();
  const rot = FACING[c.facing] ?? 0;
  const W = (c.facing === 'S' || c.facing === 'N') ? c.w : c.d;
  const D = (c.facing === 'S' || c.facing === 'N') ? c.d : c.w;
  const y = flatY(name);
  g.position.set(c.x, y, c.z); g.rotation.y = rot; g.updateMatrixWorld();
  const temple = c.type === 'temple';
  // 围墙（前面留门）
  const gap = 1.7;
  const path = [[gap, D / 2], [W / 2, D / 2], [W / 2, -D / 2], [-W / 2, -D / 2], [-W / 2, D / 2], [-gap, D / 2]];
  const wall = garden_wall(path, { closed: false, h: 2.4 });
  if (temple) wall.children[0].material = mat('templeWall', () => new THREE.MeshStandardMaterial({ color: '#c9a25a', roughness: 0.95 }));
  g.add(wall);
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1];
    addRectCollider(g, (ax + bx) / 2, (az + bz) / 2, Math.max(Math.abs(bx - ax) / 2, 0.35), Math.max(Math.abs(bz - az) / 2, 0.35));
  }
  const gate = gateHouse(name, { w: gap * 2 - 0.2 }); gate.position.z = D / 2; g.add(gate);
  // 庭院铺地
  const bt = brickTex(); bt.wrapS = bt.wrapT = THREE.RepeatWrapping; bt.repeat.set(W / 4, D / 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.5, D - 0.5), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.03; floor.receiveShadow = true; g.add(floor);
  // 正殿
  const hw = Math.min(W * 0.62, 12), hd = Math.min(D * 0.34, 5.5);
  const main = hall({ w: hw, d: hd, h: 3.3, roof: c.roof === 'gable' ? 'gable' : 'hip', roofColor: temple ? '#4c4d52' : '#56585d',
    lattice: name === '潇湘馆' ? 1 : 0, columnColor: temple ? '#7a3a22' : null });
  main.position.z = -D / 2 + hd / 2 + 1.4; g.add(main);
  addRectCollider(g, 0, main.position.z, (hw + 1.6) / 2, (hd + 1.6) / 2);
  // 厢房
  if (W >= 16 && !temple) {
    for (const sx of [-1, 1]) {
      const wl = Math.min(D * 0.26, 5), wz = D / 2 - 1.8 - wl / 2;
      const wing = hall({ w: wl, d: 3.2, h: 2.7, roof: 'gable', base: 0.4, porch: false });
      wing.position.set(sx * (W / 2 - 2.4), 0, wz); wing.rotation.y = -sx * Math.PI / 2; g.add(wing);
      addRectCollider(g, sx * (W / 2 - 2.4), wz, 2.4, (wl + 1.6) / 2);
    }
  }
  // 灯笼：院门两侧 + 殿前
  for (const sx of [-1, 1]) {
    lanterns.push(worldPt(g, sx * (gap - 0.1), 2.35, D / 2 + 0.35));
    lanterns.push(worldPt(g, sx * hw * 0.32, 3.4, main.position.z + hd / 2 + 0.75));
  }
  // 院中植物（局部坐标 → 世界）
  const plant = (type, lx, lz, s = 1) => { const p = worldPt(g, lx, 0, lz); veg.add(type, p[0], p[2], s); };
  const fz = main.position.z + hd / 2 + 2.6;   // 正殿前一排
  const R = rng(name.charCodeAt(0));
  for (const kind of c.plants || []) {
    if (kind === 'bamboo') {
      for (let i = 0; i < 70; i++) {
        const side = R() < 0.5 ? -1 : 1;
        plant('bamboo', side * (W / 2 - 0.8 - R() * 2.2), -D / 2 + 1 + R() * (D - 3), 0.8 + R() * 0.4);
      }
      for (let i = 0; i < 90; i++) {   // 院外竹林
        const a = R() * Math.PI * 2, r = Math.max(W, D) / 2 + 2 + R() * 7;
        const p = worldPt(g, Math.cos(a) * r, 0, Math.sin(a) * r - 2);
        if (Math.sin(a) > 0.75) continue;
        if (groundH(p[0], p[2]) > 0.4) veg.add('bamboo', p[0], p[2], 0.9 + R() * 0.5);
      }
    }
    if (kind === 'banana') { plant('banana', -W / 2 + 1.8, fz, 1.1); plant('banana', -W / 2 + 2.6, fz + 1.4, 0.9); }
    if (kind === 'begonia') plant('begonia', W / 2 - 2.0, fz, 0.9);
    if (kind === 'pear') plant('pear', W / 2 - 2.0, fz, 0.8);
    if (kind === 'phoenix') plant('ginkgo', W / 2 - 2.0, fz, 0.8);
    if (kind === 'osmanthus') { plant('osmanthus', W / 2 - 1.8, fz, 0.8); plant('osmanthus', -W / 2 + 1.8, fz, 0.7); }
    if (kind === 'pine') plant('pine', W / 2 - 2.0, fz, 0.7);
    if (kind === 'plum') {
      for (let i = 0; i < 12; i++) { const a = R() * 6.28, r = W / 2 + 1.5 + R() * 5; const p = worldPt(g, Math.cos(a) * r, 0, Math.sin(a) * r); veg.add('plum', p[0], p[2], 0.9 + R() * 0.4); }
      plant('plum', W / 2 - 2, fz, 0.8); plant('plum', -W / 2 + 2, fz, 0.8);
    }
    if (kind === 'rocks') {
      const rg = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const r = new THREE.Mesh(rockGeo(i + 5, 0.6 + R() * 0.5), rockMat());
        r.position.set((R() - 0.5) * 3, 0.5 + R() * 0.6, (R() - 0.5) * 1.6); r.castShadow = true; rg.add(r);
      }
      rg.position.set(-W / 4, 0, 0.6); g.add(rg);
      addRectCollider(g, -W / 4, 0.6, 1.8, 1.2);
      for (let i = 0; i < 8; i++) plant('grass', (R() - 0.5) * W * 0.8, (R() - 0.5) * D * 0.5, 1.2);
    }
  }
  if (temple) {   // 香炉
    const burner = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.5, 0], [0.45, 0.2], [0.7, 0.5], [0.65, 0.9], [0.4, 1.0], [0, 1.0]].map(([a, b]) => new THREE.Vector2(a, b)), 12), mat('bronze', () => new THREE.MeshStandardMaterial({ color: '#5b4a2a', metalness: 0.6, roughness: 0.4 })));
    burner.position.set(0, 0, 0.8); burner.castShadow = true; g.add(burner);
    g.userData.smoke = worldPt(g, 0, 1.2, 0.8);
  }
  return g;
}

// ---------------------------------------------------------------- 稻香村
function farm(name, c, veg) {
  const g = new THREE.Group();
  const y = flatY(name);
  g.position.set(c.x, y, c.z); g.rotation.y = FACING[c.facing]; g.updateMatrixWorld();
  const W = c.d, D = c.w;   // 朝东
  // 篱笆
  const postGeo = new THREE.CylinderGeometry(0.06, 0.07, 1.3, 5);
  const fence = [];
  const ring = [[1.6, D / 2], [W / 2, D / 2], [W / 2, -D / 2], [-W / 2, -D / 2], [-W / 2, D / 2], [-1.6, D / 2]];
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 0.6);
    for (let k = 0; k <= n; k++) fence.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
    addRectCollider(g, (ax + bx) / 2, (az + bz) / 2, Math.max(Math.abs(bx - ax) / 2, 0.25), Math.max(Math.abs(bz - az) / 2, 0.25));
    for (const hgt of [0.45, 0.95]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(L, 0.06, 0.06), M.wood());
      rail.position.set((ax + bx) / 2, hgt, (az + bz) / 2); rail.rotation.y = -Math.atan2(bz - az, bx - ax); g.add(rail);
    }
  }
  const fm = new THREE.InstancedMesh(postGeo, mat('bambooPost', () => new THREE.MeshStandardMaterial({ color: '#a89260', roughness: 0.9 })), fence.length);
  fence.forEach(([x, z], i) => fm.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.65, z)));
  fm.castShadow = true; g.add(fm);
  // 茅屋
  for (const [hx, hz, rw, s] of [[0, -D / 2 + 3.2, 8, 1], [-W / 2 + 3, 0, 5, 0.85]]) {
    const hut = hall({ w: rw, d: 4, h: 2.6, roof: 'thatch', base: 0.3, porch: false, columnColor: '#7a6a4a' });
    hut.position.set(hx, 0, hz); hut.scale.setScalar(s); if (hx !== 0) hut.rotation.y = Math.PI / 2; g.add(hut);
    addRectCollider(g, hx, hz, hx !== 0 ? 3 * s : (rw + 1.6) / 2 * s, hx !== 0 ? (rw + 1.6) / 2 * s : 3 * s);
  }
  // 菜畦
  const rows = new THREE.Group();
  const soil = new THREE.Mesh(new THREE.BoxGeometry(6, 0.18, 5.5), mat('soil', () => new THREE.MeshStandardMaterial({ color: '#6b5236', roughness: 1 })));
  soil.position.set(W / 2 - 4, 0.09, 1); soil.receiveShadow = true; rows.add(soil);
  const cab = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.28, 0).scale(1, 0.7, 1), mat('cabbage', () => new THREE.MeshStandardMaterial({ color: '#7fa34a', flatShading: true })), 40);
  let n = 0;
  for (let i = 0; i < 5; i++) for (let j = 0; j < 8; j++) cab.setMatrixAt(n++, new THREE.Matrix4().makeTranslation(W / 2 - 6.6 + i * 1.3, 0.3, -1.4 + j * 0.68));
  cab.castShadow = true; rows.add(cab); g.add(rows);
  // 井
  const well = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.75, 0.8, 12, 1, true), M.stoneDark());
  well.position.set(-2, 0.4, 2.5); g.add(well);
  // 杏帘
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 5, 6), M.wood());
  pole.position.set(3.5, 2.5, D / 2 - 1); g.add(pole);
  const flagTex = canvasTex(64, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e8dcc0'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2b4a6b'; ctx.fillRect(0, 0, w, 14); ctx.fillRect(0, h - 14, w, 14);
    ctx.fillStyle = '#7a2a1e'; ctx.font = '40px "MaShan", serif'; ctx.textAlign = 'center';
    [...'杏帘在望'].forEach((ch, i) => ctx.fillText(ch, w / 2, 58 + i * 50));
  });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 2.6, 1, 6), new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.9 }));
  flag.geometry.translate(0.4, -1.3, 0);
  flag.position.set(3.56, 4.9, D / 2 - 1); flag.name = 'xinglian'; g.add(flag);
  g.userData.flag = flag;
  const gate = gateHouse('稻香村', { w: 3.0, roofColor: '#8a7a50' }); gate.position.z = D / 2; g.add(gate);
  const R = rng(5);
  for (let i = 0; i < 6; i++) { const p = worldPt(g, (R() - 0.5) * (W + 10), 0, -D / 2 - 2 - R() * 6); veg.add('peach', p[0], p[2], 0.9 + R() * 0.4); }
  lanterns.push(worldPt(g, -1.4, 2.3, D / 2 + 0.35), worldPt(g, 1.4, 2.3, D / 2 + 0.35));
  return g;
}

// ---------------------------------------------------------------- 水榭 / 水边楼
function paintingTex() {
  return canvasTex(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#efe6cf'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(40,40,40,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(10, 110); ctx.bezierCurveTo(60, 60, 90, 90, 130, 70); ctx.bezierCurveTo(170, 50, 210, 80, 246, 60); ctx.stroke();
    ctx.fillStyle = 'rgba(60,90,90,0.35)'; ctx.beginPath(); ctx.ellipse(130, 120, 60, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(160,40,30,0.7)'; ctx.fillRect(80, 92, 18, 10); ctx.fillRect(170, 80, 14, 9);
    ctx.fillStyle = '#a3261e'; ctx.fillRect(226, 130, 14, 14);
  });
}
function waterPavilion(name, c) {
  const g = new THREE.Group();
  const deckY = 0.72;
  g.position.set(c.x, 0, c.z); g.rotation.y = c.rot || 0; g.updateMatrixWorld();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(c.w, 0.25, c.d), M.wood());
  deck.position.y = deckY - 0.12; deck.castShadow = deck.receiveShadow = true; g.add(deck);
  DECKS.push({ x: c.x, z: c.z, w: c.w, d: c.d, rot: -(c.rot || 0), y: deckY });
  const pile = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.12, 2, 6), M.stoneDark(), 8);
  let k = 0;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const f of [0.45, 0.2]) pile.setMatrixAt(k++, new THREE.Matrix4().makeTranslation(sx * c.w * f, -0.5, sz * c.d * 0.42));
  g.add(pile);
  const ph = c.small ? 2.6 : 3.0;
  const body = c.small
    ? pavilion({ r: Math.min(c.w, c.d) * 0.38, sides: 4, h: ph, base: 0.05, railing: true })
    : hall({ w: c.w - 2, d: c.d - 2, h: ph, roof: 'hip', base: 0.05, walls: false });
  body.position.y = deckY; if (c.small) body.rotation.y = Math.PI / 4; g.add(body);
  // 栏杆
  const rail = new THREE.Mesh(new THREE.BoxGeometry(c.w, 0.08, 0.08), M.lacquer());
  for (const sz of [-1, 1]) { const r = rail.clone(); r.position.set(0, deckY + 0.65, sz * c.d / 2); g.add(r); }
  const pl = plaque(name, { w: 1.8, h: 0.55 }); pl.position.set(0, deckY + ph - 0.25, c.d / 2 - 0.6); g.add(pl);
  lanterns.push(worldPt(g, -c.w / 2 + 0.8, deckY + ph - 0.5, c.d / 2 - 0.4), worldPt(g, c.w / 2 - 0.8, deckY + ph - 0.5, c.d / 2 - 0.4));
  if (name === '藕香榭') {
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.9), M.wood()); table.position.set(-0.6, deckY + 0.8, -0.6); g.add(table);
    for (const [lx, lz] of [[-0.8, -0.35], [0.8, -0.35], [-0.8, 0.35], [0.8, 0.35]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 0.06), M.wood()); leg.position.set(-0.6 + lx, deckY + 0.4, -0.6 + lz); g.add(leg);
    }
    const scroll = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), new THREE.MeshStandardMaterial({ map: paintingTex(), roughness: 0.9 }));
    scroll.rotation.x = -Math.PI / 2 + 0.05; scroll.position.set(-0.6, deckY + 0.85, -0.6); g.add(scroll);
    g.userData.chrys = [[c.w / 2 - 0.6, c.d / 2 - 0.6], [c.w / 2 - 1.3, c.d / 2 - 0.6], [-c.w / 2 + 0.6, c.d / 2 - 0.6], [c.w / 2 - 0.6, -c.d / 2 + 0.7]]
      .map(([lx, lz]) => worldPt(g, lx, deckY, lz));
  }
  return g;
}
function waterHall(name, c) {
  const g = new THREE.Group();
  const y = Math.max(groundH(c.x, c.z), 0.4);
  g.position.set(c.x, y, c.z); g.rotation.y = c.rot || 0; g.updateMatrixWorld();
  const h = hall({ w: c.w, d: c.d, h: 3, roof: 'hip', double: true, roofColor: '#56585d' });
  g.add(h);
  addRectCollider(g, 0, 0, (c.w + 1.6) / 2, (c.d + 1.6) / 2);
  const pl = plaque(name, { w: 2, h: 0.6 }); pl.position.set(0, 3.2, c.d / 2 + 0.65); g.add(pl);
  lanterns.push(worldPt(g, -c.w / 3, 3.4, c.d / 2 + 0.75), worldPt(g, c.w / 3, 3.4, c.d / 2 + 0.75));
  return g;
}

// ---------------------------------------------------------------- 大观楼（省亲别墅）
function tower(name, c) {
  const g = new THREE.Group();
  const y = flatY(name);
  g.position.set(c.x, y, c.z); g.updateMatrixWorld();
  const terr = new THREE.Mesh(new THREE.BoxGeometry(c.w + 6, 1.8, c.d + 2), M.marble());
  terr.position.y = 0.9; terr.castShadow = terr.receiveShadow = true; g.add(terr);
  const stairs = new THREE.Mesh(new THREE.BoxGeometry(5, 0.9, 3), M.marble()); stairs.position.set(0, 0.45, c.d / 2 + 2.2); g.add(stairs);
  const main = hall({ w: 14, d: 7, h: 4, roof: 'hip', double: true, roofColor: '#c8963a', base: 0.4 });
  main.position.y = 1.8; g.add(main);
  for (const sx of [-1, 1]) {
    const side = hall({ w: 5, d: 4.5, h: 3.2, roof: 'hip', double: true, roofColor: '#c8963a', base: 0.4 });
    side.position.set(sx * (c.w / 2 + 1.5), 1.8, 0.6); g.add(side);
    const corr = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 2.2), M.lacquer()); corr.position.set(sx * 9.6, 3.1, 0.4); g.add(corr);
    const cr = gableRoof(3.8, 3, 0.8, { color: '#c8963a' }); cr.rotation.y = Math.PI / 2; cr.position.set(sx * 9.6, 4.4, 0.4); g.add(cr);
  }
  const pl = plaque('大观楼', { w: 3, h: 0.9 }); pl.position.set(0, 6.4, 4.7); g.add(pl);
  addRectCollider(g, 0, 0, (c.w + 6) / 2, (c.d + 2) / 2);
  // 玉石牌坊
  const arch = paifang('省亲别墅');
  arch.position.set(0, 0, c.d / 2 + 8); g.add(arch);
  lanterns.push(worldPt(g, -3, 5.6, 4.6), worldPt(g, 3, 5.6, 4.6), worldPt(g, -1.6, 3.2, c.d / 2 + 8.4), worldPt(g, 1.6, 3.2, c.d / 2 + 8.4));
  return g;
}

// ---------------------------------------------------------------- 牌坊（四柱三间三楼）
function paifang(front, back = null, { h = 5, pillar = M.marble(), beam = M.marble(), roof = '#c8963a', bg = '#3a2a1a', fg = '#e2b65a', bases = false } = {}) {
  const arch = new THREE.Group();
  for (const sx of [-4.2, -1.6, 1.6, 4.2]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, h, 0.5), pillar); p.position.set(sx, h / 2, 0); p.castShadow = true; arch.add(p);
    if (bases) {   // 夹杆石
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.0, 1.4), M.stone()); b.position.set(sx, 0.5, 0); b.castShadow = b.receiveShadow = true; arch.add(b);
    }
  }
  const bm = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.6, 0.6), beam); bm.position.y = h - 0.6; bm.castShadow = true; arch.add(bm);
  if (bases) {   // 次间额枋与花板
    for (const sx of [-1, 1]) { const b2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 0.4), beam); b2.position.set(sx * 2.9, h - 1.4, 0); arch.add(b2); }
    const gb = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.62), M.gold()); gb.position.y = h - 0.95; arch.add(gb);
  }
  const ar = hipRoof(5, 1.8, 0.9, { color: roof, lift: 0.5 }); ar.position.y = h; ar.userData.roof = true; arch.add(ar);
  for (const sx of [-1, 1]) { const r2 = hipRoof(3.2, 1.6, 0.7, { color: roof, lift: 0.4 }); r2.position.set(sx * 3, h - 0.4, 0); r2.userData.roof = true; arch.add(r2); }
  const ap = plaque(front, { w: 2.6, h: 0.7, bg, fg }); ap.position.set(0, h - 1.2, 0.32); arch.add(ap);
  if (back) { const bp = plaque(back, { w: 2.6, h: 0.7, bg, fg }); bp.position.set(0, h - 1.2, -0.32); bp.rotation.y = Math.PI; arch.add(bp); }
  return arch;
}

// ---------------------------------------------------------------- 入园广场：铺地、朱漆牌楼「曲径通幽」、菊花台、银杏、立峰石
function plazaTex() {
  return canvasTex(1024, 1024, (ctx, w) => {
    const c = w / 2, R = rng(31);
    ctx.fillStyle = '#8e8676'; ctx.fillRect(0, 0, w, w);
    // 一圈圈石板
    for (let r = 60, ring = 0; r < c; r += 46, ring++) {
      const n = Math.floor((2 * Math.PI * r) / 70);
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2 + ring * 0.3, a1 = ((i + 1) / n) * Math.PI * 2 + ring * 0.3;
        ctx.beginPath(); ctx.arc(c, c, r + 44, a0, a1); ctx.arc(c, c, r + 2, a1, a0, true); ctx.closePath();
        ctx.fillStyle = `hsl(36, ${7 + R() * 7}%, ${47 + R() * 11}%)`; ctx.fill();
      }
    }
    // 外缘深色镶边
    ctx.lineWidth = 26; ctx.strokeStyle = '#4f483e'; ctx.beginPath(); ctx.arc(c, c, c - 16, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 4; ctx.strokeStyle = '#b8ae9a'; ctx.beginPath(); ctx.arc(c, c, c - 34, 0, Math.PI * 2); ctx.stroke();
    // 中心海棠花纹（卵石拼花）
    ctx.save(); ctx.translate(c, c); ctx.scale(0.62, 0.62);
    for (let i = 0; i < 5; i++) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.beginPath(); ctx.ellipse(0, -62, 34, 52, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#7a4a3e'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#c9bca4'; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fillStyle = '#d7a64a'; ctx.fill();
    ctx.restore();
  });
}
function entrancePlaza(veg) {
  const g = new THREE.Group();
  const { x: cx, z: cz } = PLAZA, R = rng(57);
  // 铺地：贴合地形的圆盘
  const disc = new THREE.CircleGeometry(6.4, 72).rotateX(-Math.PI / 2);
  const dp = disc.attributes.position;
  for (let i = 0; i < dp.count; i++) dp.setY(i, groundH(cx + dp.getX(i), cz + dp.getZ(i)) + 0.08);
  disc.computeVertexNormals();
  const pave = new THREE.Mesh(disc, new THREE.MeshStandardMaterial({ map: plazaTex(), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4 }));
  pave.position.set(cx, 0, cz); pave.receiveShadow = true; g.add(pave);

  // 朱漆牌楼：横跨通往沁芳池的路，正面朝向广场
  const A = NODES.e1, B = NODES.lakeS, t = 0.42;
  const ax = A[0] + (B[0] - A[0]) * t, az = A[1] + (B[1] - A[1]) * t;
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]), px = -(B[1] - A[1]) / L, pz = (B[0] - A[0]) / L;
  const arch = paifang('曲径通幽', '沁芳', {
    h: 5.6, pillar: M.lacquer(), bases: true,
    beam: mat('archBeam', () => new THREE.MeshStandardMaterial({ color: '#2f6a66', roughness: 0.6 })),
    roof: '#3e6b5a', bg: '#1f3550', fg: '#e8c062',
  });
  arch.position.set(ax, groundH(ax, az), az);
  arch.rotation.y = Math.atan2(-pz, px); arch.scale.set(0.9, 1, 1);   // 本地 x 轴横跨路面，本地 +z（正面匾额）朝向广场
  g.add(arch); arch.updateMatrixWorld(true);
  for (const sx of [-4.2, -1.6, 1.6, 4.2]) { const p = worldPt(arch, sx, 0, 0); COLLIDERS.push({ x: p[0], z: p[2], r: 0.55 }); }
  for (const sx of [-2.9, 2.9]) lanterns.push(worldPt(arch, sx, 3.9, 0.55), worldPt(arch, sx, 3.9, -0.55));

  // 各路口的方向，用来避开路面
  const exits = EDGES.filter(([a, b]) => a === 'e1' || b === 'e1').map(([a, b]) => {
    const o = NODES[a === 'e1' ? b : a]; return Math.atan2(o[1] - cz, o[0] - cx);
  });
  const clear = (a, w) => exits.every((e) => Math.abs(Math.atan2(Math.sin(a - e), Math.cos(a - e))) > w);

  // 广场边缘一圈盆菊
  for (let a = 0; a < Math.PI * 2; a += 0.17) {
    if (!clear(a, 0.3)) continue;
    const r = 6.0 + R() * 0.25, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    veg.items.chrys.push({ x, z, s: 1.05 + R() * 0.25 });
  }
  // 三层菊花台
  const woodM = M.wood();
  const terrace = (a, r) => {
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = groundH(x, z);
    const tg = new THREE.Group(); tg.position.set(x, y, z); tg.rotation.y = -a - Math.PI / 2; g.add(tg); tg.updateMatrixWorld(true);
    for (let k = 0; k < 3; k++) {
      const wdt = 3.6 - k * 0.9, step = new THREE.Mesh(new THREE.BoxGeometry(wdt, 0.42 * (k + 1), 0.75), woodM);
      step.position.set(0, 0.21 * (k + 1), -0.75 * k); step.castShadow = step.receiveShadow = true; tg.add(step);
      for (let j = 0; j < 5 - k; j++) {
        const p = worldPt(tg, -wdt / 2 + 0.42 + j * ((wdt - 0.84) / Math.max(1, 4 - k)), 0, -0.75 * k);
        veg.items.chrys.push({ x: p[0], y: y + 0.42 * (k + 1), z: p[2], s: 1.15 });
      }
    }
    COLLIDERS.push({ x, z: z, r: 1.6 });
  };
  // 立峰石：一块瘦高的太湖石
  const standing = (a, r) => {
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = groundH(x, z);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.45, 0.6, 8), M.stone()); ped.position.set(x, y + 0.3, z); ped.castShadow = ped.receiveShadow = true; g.add(ped);
    const parts = [[0, 1.3, 0, 1.0, 1.7], [0.25, 2.9, 0.1, 0.8, 1.3], [-0.15, 4.0, -0.05, 0.62, 1.1], [0.2, 4.9, 0.1, 0.45, 0.8]];
    parts.forEach(([ox, oy, oz, s, sy], k) => {
      const m = new THREE.Mesh(rockGeo(300 + k, s, 2), mat('taihu', () => new THREE.MeshStandardMaterial({ color: '#7f8389', roughness: 0.95, flatShading: true })));
      m.scale.set(1, sy, 0.8); m.position.set(x + ox, y + 0.6 + oy - 0.8, z + oz); m.rotation.y = R() * 6;
      m.castShadow = m.receiveShadow = true; g.add(m);
    });
    COLLIDERS.push({ x, z, r: 1.4 });
  };
  // 在路口之间的空当里布置
  const gaps = [];
  const sorted = [...exits].sort((p, q) => p - q);
  for (let i = 0; i < sorted.length; i++) {
    const a0 = sorted[i], a1 = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + Math.PI * 2;
    gaps.push({ mid: (a0 + a1) / 2, span: a1 - a0 });
  }
  gaps.sort((p, q) => q.span - p.span);
  // 最宽的空当（东）：菊花台，后面一棵大银杏一棵枫；牌楼西侧（西北）：大银杏；正西：立峰石
  const at = (gap, r, da = 0) => [cx + Math.cos(gap.mid + da) * r, cz + Math.sin(gap.mid + da) * r];
  terrace(gaps[0].mid, 7.6);
  veg.add('ginkgo', ...at(gaps[0], 12.5, -0.55), 1.75, 0);
  veg.add('maple', ...at(gaps[0], 13.5, -0.05), 1.4, 1);
  veg.add('ginkgo', ...at(gaps[1], 10.5, 0.1), 1.7, 2);
  standing(gaps[2].mid, 8.0);

  // 银杏落叶铺地
  const leafG = new THREE.CircleGeometry(0.09, 5).rotateX(-Math.PI / 2);
  const leaves = new THREE.InstancedMesh(leafG, new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: 0.9 }), 520);
  const col = new THREE.Color(), m4 = new THREE.Matrix4();
  for (let i = 0; i < 520; i++) {
    const a = R() * Math.PI * 2, r = Math.sqrt(R()) * 10.5, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    m4.makeRotationY(R() * 6).setPosition(x, groundH(x, z) + 0.1, z);
    leaves.setMatrixAt(i, m4); leaves.setColorAt(i, col.set(['#e9c23e', '#f0cf4f', '#dcb23a', '#d8632c'][i % 4]));
  }
  leaves.receiveShadow = true; g.add(leaves);
  return g;
}

// ---------------------------------------------------------------- 正门
function mainGate(c) {
  const g = new THREE.Group();
  g.position.set(c.x, groundH(c.x, c.z - 3), c.z); g.updateMatrixWorld();
  const h = hall({ w: 12, d: 4, h: 3.6, roof: 'hip', base: 0.5, walls: false });
  g.add(h);
  const pl = plaque('大观园', { w: 3.2, h: 1 }); pl.position.set(0, 3.5, -2.1); pl.rotation.y = Math.PI; g.add(pl);
  const pl2 = plaque('大观园', { w: 3.2, h: 1 }); pl2.position.set(0, 3.5, 2.1); g.add(pl2);
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3, 0.4), M.plaster()); w.position.set(sx * 4.2, 2, 0); g.add(w);
    addRectCollider(g, sx * 4.2, 0, 1.8, 0.4);
  }
  lanterns.push(worldPt(g, -2.4, 3.3, -2.3), worldPt(g, 2.4, 3.3, -2.3));
  return g;
}

// ---------------------------------------------------------------- 翠嶂假山、葬花冢
function rockery(x, z) {
  const g = new THREE.Group(), R = rng(42);
  for (let i = 0; i < 14; i++) {
    const s = 0.8 + R() * 1.2, r = new THREE.Mesh(rockGeo(100 + i, s, 2), rockMat());
    r.position.set(x + (R() - 0.5) * 10, groundH(x, z) + s * 0.8 + (i > 8 ? 1.6 : 0), z + (R() - 0.5) * 2.4);
    r.rotation.set(R(), R() * 6, R()); r.castShadow = r.receiveShadow = true; g.add(r);
  }
  COLLIDERS.push({ x, z, hw: 5.5, hd: 1.8, rot: 0 });
  const moss = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, 1).scale(1, 0.35, 1), new THREE.MeshStandardMaterial({ color: '#5d7040', flatShading: true }));
  moss.position.set(x - 1, groundH(x, z) + 3.6, z); g.add(moss);
  return g;
}
function flowerMound(x, z, veg) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1), mat('mound', () => new THREE.MeshStandardMaterial({ color: '#6e5a40', roughness: 1 })));
  m.position.set(x - 1.8, groundH(x - 1.8, z + 1.2), z + 1.2); m.receiveShadow = m.castShadow = true; g.add(m);
  const petals = new THREE.InstancedMesh(new THREE.CircleGeometry(0.06, 5).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f0b7c0', side: THREE.DoubleSide }), 80);
  const R = rng(9);
  for (let i = 0; i < 80; i++) { const a = R() * 6.28, r = R() * 2.4; petals.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x - 1.8 + Math.cos(a) * r, groundH(x, z) + 0.05 + (r < 1.3 ? 0.55 * (1 - r / 1.4) : 0), z + 1.2 + Math.sin(a) * r)); }
  g.add(petals);
  for (const [dx, dz] of [[-4.5, 0], [0.5, 3], [-3, 3.8], [1.8, -0.8]]) veg.add('peach', x + dx, z + dz, 1);
  COLLIDERS.push({ x: x - 1.8, z: z + 1.2, r: 1.4 });
  return g;
}

// ---------------------------------------------------------------- 园墙与园外
function perimeter() {
  const { x0, x1, z0, z1 } = BOUNDS;
  const g = new THREE.Group();
  const path = [[7, z1], [x1, z1], [x1, z0], [x0, z0], [x0, z1], [-7, z1]];
  g.add(garden_wall(path, { closed: false, h: 3.2, thick: 0.6 }));
  return g;
}
function outsideRoofs() {
  const geos = [], R = rng(77);
  const spots = [];
  for (let i = 0; i < 26; i++) spots.push([-95 + R() * 190, 70 + R() * 30]);
  for (let i = 0; i < 10; i++) spots.push([92 + R() * 25, -50 + R() * 110]);
  for (let i = 0; i < 8; i++) spots.push([-92 - R() * 25, -50 + R() * 110]);
  for (const [x, z] of spots) {
    const w = 8 + R() * 8, d = 5 + R() * 3;
    const roof = hipRoof(w + 2, d + 2, d * 0.45, { lift: 0.6 });
    const rg = roof.children[0].geometry.clone();
    const y = groundH(x, z) + 3;
    rg.rotateY(R() < 0.5 ? 0 : Math.PI / 2).translate(x, y, z);
    const body = new THREE.BoxGeometry(w, 3, d).toNonIndexed();
    const col = new Float32Array(body.attributes.position.count * 3).fill(0.85);
    body.setAttribute('color', new THREE.BufferAttribute(col, 3));
    body.setAttribute('uv', body.attributes.uv);
    body.translate(x, y - 1.5, z);
    geos.push(rg.toNonIndexed(), body);
  }
  const mesh = new THREE.Mesh(mergeGeometries(geos.map((g) => { g.deleteAttribute('normal'); return g; })), roofMatPlain());
  mesh.geometry.computeVertexNormals();
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
const roofMatPlain = () => mat('outsideRoof', () => new THREE.MeshStandardMaterial({ color: '#5a6070', vertexColors: true, roughness: 0.8 }));

// ---------------------------------------------------------------- 路灯
function pathLanterns() {
  const R = rng(3);
  for (const [a, b] of EDGES) {
    const A = NODES[a], B = NODES[b], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (L < 9) continue;
    const n = Math.floor(L / 13);
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1), side = (i % 2 ? 1 : -1);
      const dx = (B[0] - A[0]) / L, dz = (B[1] - A[1]) / L;
      const x = A[0] + (B[0] - A[0]) * t - dz * side * 1.7, z = A[1] + (B[1] - A[1]) * t + dx * side * 1.7;
      const y = groundH(x, z);
      if (y < 0.3) continue;
      poles.push([x, y, z]); lanterns.push([x + dx * 0.35, y + 2.05, z + dz * 0.35]);
      COLLIDERS.push({ x, z, r: 0.2 });
    }
  }
  void R;
}

// ---------------------------------------------------------------- 总装
export function buildGarden(veg) {
  const root = new THREE.Group();
  const special = {};
  for (const [name, c] of Object.entries(COMPOUNDS)) {
    let g;
    if (c.type === 'courtyard' || c.type === 'temple') g = courtyard(name, c, veg);
    else if (c.type === 'farm') g = farm(name, c, veg);
    else if (c.type === 'waterpavilion') g = waterPavilion(name, c);
    else if (c.type === 'waterhall') g = waterHall(name, c);
    else if (c.type === 'tower') g = tower(name, c);
    else if (c.type === 'gatehouse') g = mainGate(c);
    if (g) { g.name = name; root.add(g); special[name] = g; }
  }
  root.add(rockery(0, 44));
  root.add(entrancePlaza(veg));
  root.add(flowerMound(-14, 49, veg));
  root.add(perimeter());
  // 桥：沁芳亭桥带亭
  for (const b of BRIDGES) {
    const mid = b.pts[Math.floor(b.pts.length / 2)];
    const isQF = Math.hypot(mid[0] + 5, mid[1] - 27) < 4;
    root.add(bridgeMesh(b, { pavilionAt: isQF ? '沁芳' : null }));
  }
  // 藕香榭菊花
  for (const p of special['藕香榭']?.userData.chrys || []) veg.items.chrys.push({ x: p[0], y: p[1], z: p[2], s: 1 });
  const R = rng(8);
  for (let i = 0; i < 10; i++) veg.items.chrys.push({ x: 36 + R() * 4, z: 5 + R() * 3, s: 0.9 });   // 秋爽斋外
  pathLanterns();
  const lm = lanternMesh(lanterns.length);
  lanterns.forEach((p, i) => lm.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...p)));
  root.add(lm);
  const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.08, 2.3, 6), M.wood(), poles.length);
  poles.forEach(([x, y, z], i) => pm.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y + 1.15, z)));
  pm.castShadow = true; root.add(pm);
  const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.05, 0.05), M.wood(), poles.length);
  poles.forEach(([x, y, z], i) => arm.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y + 2.3, z)));
  root.add(arm);
  root.traverse((o) => { if (o.isMesh && o.castShadow === false && !o.userData.noAO) o.receiveShadow = true; });
  return { root, special, lanterns };
}
