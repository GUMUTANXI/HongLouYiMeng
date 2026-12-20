// 太虚幻境：云海上的浮岛。牌坊、薄命司、孽海情天、仙桃、瀑布、流光。
import * as THREE from 'three';
import { U } from '../engine/env.js';
import { canvasTex } from '../engine/kit.js';
import { hall, plaque, hipRoof, M, mat } from './architecture.js';
import { TAIXU } from './layout.js';
import { sparkles } from './particles.js';

function cloudTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    for (let i = 0; i < 26; i++) {
      const x = w / 2 + (Math.random() - 0.5) * w * 0.55, y = h / 2 + (Math.random() - 0.5) * h * 0.3, r = 30 + Math.random() * 60;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,248,255,0.5)'); g.addColorStop(1, 'rgba(255,240,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
  });
}

export function buildTaixu() {
  const g = new THREE.Group();
  g.position.set(TAIXU.x, TAIXU.y, TAIXU.z);
  const R = TAIXU.r;
  // 倒悬崖石
  const rock = new THREE.ConeGeometry(R, 22, 28, 8, true);
  rock.rotateX(Math.PI); rock.translate(0, -11, 0);
  const p = rock.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const n = 1 + Math.sin(a * 7 + y * 0.4) * 0.12 + Math.sin(a * 13 - y) * 0.06;
    p.setXYZ(i, x * n, y + Math.sin(a * 5) * 1.2, z * n);
  }
  rock.computeVertexNormals();
  const rockM = new THREE.MeshStandardMaterial({ color: '#8a7fa0', roughness: 0.9, flatShading: true, emissive: '#6a4a8a', emissiveIntensity: 0.25, side: THREE.DoubleSide });
  g.add(new THREE.Mesh(rock, rockM));
  // 白玉台面
  const top = new THREE.Mesh(new THREE.CylinderGeometry(R, R - 0.6, 1.2, 40), M.marble());
  top.position.y = -0.4; top.receiveShadow = true; g.add(top);
  const tile = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#cfc6d6'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(170,150,190,0.5)'; ctx.lineWidth = 2;
    for (let r = 20; r < 128; r += 22) { ctx.beginPath(); ctx.arc(128, 128, r, 0, Math.PI * 2); ctx.stroke(); }
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R - 0.4, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tile, roughness: 0.4 }));
  floor.position.y = 0.21; floor.receiveShadow = true; g.add(floor);
  // 栏杆
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.9, 0.2), M.marble(), 64);
  for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2; posts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(Math.cos(a) * (R - 0.8), 0.65, Math.sin(a) * (R - 0.8))); }
  g.add(posts);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(R - 0.8, 0.07, 6, 80).rotateX(Math.PI / 2), M.marble()); rail.position.y = 1.05; g.add(rail);
  // 石牌坊
  const arch = new THREE.Group();
  for (const sx of [-3.2, 3.2]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6, 0.6), M.marble()); c.position.set(sx, 3, 0); c.castShadow = true; arch.add(c); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(8, 0.7, 0.7), M.marble()); beam.position.y = 5.6; arch.add(beam);
  const ar = hipRoof(8.6, 2, 1.1, { color: '#8a6aa0', ridgeColor: '#5a4a6a', lift: 0.7 }); ar.position.y = 6; ar.userData.roof = true; arch.add(ar);
  const pl = plaque('太虚幻境', { w: 3.6, h: 1, bg: '#2a1f30', fg: '#f0d890' }); pl.position.set(0, 4.8, 0.4); arch.add(pl);
  const c1 = plaque('假作真时真亦假', { w: 0.5, h: 3.6, vertical: true, bg: '#2a1f30', fg: '#f0d890' }); c1.position.set(3.2, 2.6, 0.34); arch.add(c1);
  const c2 = plaque('无为有处有还无', { w: 0.5, h: 3.6, vertical: true, bg: '#2a1f30', fg: '#f0d890' }); c2.position.set(-3.2, 2.6, 0.34); arch.add(c2);
  arch.position.set(0, 0.2, 9); g.add(arch);
  // 两殿
  for (const [name, x] of [['薄命司', -10], ['孽海情天', 10]]) {
    const h = hall({ w: 8, d: 5, h: 3.2, roof: 'hip', roofColor: '#7a5a92', base: 0.5 });
    h.position.set(x, 0.2, -8); h.rotation.y = x < 0 ? 0.35 : -0.35; g.add(h);
    const p2 = plaque(name, { w: 2.6, h: 0.7, bg: '#2a1f30', fg: '#f0d890' }); p2.position.set(0, 3.5, 3.4); h.add(p2);
  }
  // 仙桃
  const trunk = new THREE.CylinderGeometry(0.15, 0.25, 2.4, 6).translate(0, 1.2, 0);
  const crown = new THREE.IcosahedronGeometry(1.6, 1).translate(0, 3.2, 0);
  const tm = mat('taixuTrunk', () => new THREE.MeshStandardMaterial({ color: '#6a4a5a', flatShading: true }));
  const cm = mat('taixuCrown', () => new THREE.MeshStandardMaterial({ color: '#f4b8d4', flatShading: true, emissive: '#c06090', emissiveIntensity: 0.35 }));
  for (const [x, z] of [[-16, 4], [15, 6], [-6, -16], [7, -17], [17, -6], [-17, -7]]) {
    const t = new THREE.Mesh(trunk, tm); t.position.set(x, 0.2, z); g.add(t);
    const c = new THREE.Mesh(crown, cm); c.position.set(x, 0.2, z); c.castShadow = true; g.add(c);
  }
  // 瀑布
  const fallTex = canvasTex(64, 256, (ctx, w, h) => {
    for (let x = 0; x < w; x += 2) { ctx.fillStyle = `rgba(255,255,255,${0.2 + Math.random() * 0.6})`; ctx.fillRect(x, 0, 1.5, h); }
  }, { repeat: [1, 2] });
  fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping;
  const fallM = new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false });
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(4, 30), fallM);
  fall.position.set(R * 0.72, -15, R * 0.7); fall.rotation.y = -Math.PI / 4; fall.userData.noAO = true; g.add(fall);
  // 云
  const ct = cloudTex();
  const clouds = new THREE.Group();
  for (let i = 0; i < 34; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, transparent: true, depthWrite: false, opacity: 0.85, color: new THREE.Color().setHSL(0.83, 0.4, 0.92) }));
    const a = Math.random() * Math.PI * 2, r = R * (0.8 + Math.random() * 1.6);
    s.position.set(Math.cos(a) * r, -12 - Math.random() * 18, Math.sin(a) * r);
    const sc = 14 + Math.random() * 22; s.scale.set(sc, sc * 0.55, 1);
    s.userData = { a, r, sp: 0.01 + Math.random() * 0.02, noAO: true };
    clouds.add(s);
  }
  g.add(clouds);
  g.add(sparkles(220, [0, 0, 0], R * 1.2, 14));
  // 从园子北面升起的虹桥（远景提示）
  const bridgeCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -TAIXU.y + 6, 100), new THREE.Vector3(0, -10, 60), new THREE.Vector3(0, -1, R + 2)]);
  const rainbow = new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 40, 1.2, 8, false), new THREE.MeshBasicMaterial({ color: '#ffd8f0', transparent: true, opacity: 0.25, depthWrite: false }));
  rainbow.userData.noAO = true; g.add(rainbow);
  g.userData.update = (dt) => {
    fallTex.offset.y -= dt * 0.9;
    for (const s of clouds.children) { s.userData.a += s.userData.sp * dt; s.position.x = Math.cos(s.userData.a) * s.userData.r; s.position.z = Math.sin(s.userData.a) * s.userData.r; }
    rockM.emissiveIntensity = 0.2 + Math.sin(U.uTime.value * 0.8) * 0.08;
  };
  return g;
}
