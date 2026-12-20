// 程序化 Q 版人物：分件建模 + 卡通着色 + 描边 + 程序化动画 + 披帛物理。
import * as THREE from 'three';
import { U } from '../engine/env.js';
import { emotionIcon, faceTexture } from './face.js';

// ---------------------------------------------------------------- 共用材质
const grad = (() => {
  const d = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
})();
const toonCache = new Map();
function toon(color, { dream = false, emissive = null } = {}) {
  const key = color + dream + emissive;
  if (!toonCache.has(key)) {
    const m = new THREE.MeshToonMaterial({ color, gradientMap: grad });
    if (emissive) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = 1.6; }
    if (dream) {
      m.transparent = true; m.opacity = 0.82;
      m.emissive = new THREE.Color(color).multiplyScalar(0.35);
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = U.uTime;
        sh.fragmentShader = 'uniform float uTime;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.2);
           totalEmissiveRadiance += vec3(1.0, 0.85, 1.0) * rim * (0.9 + 0.3 * sin(uTime * 2.0));`);
      };
    }
    toonCache.set(key, m);
  }
  return toonCache.get(key);
}
const OUTLINE = new THREE.ShaderMaterial({
  uniforms: { thick: { value: 0.016 }, color: { value: new THREE.Color('#2a1c16') } },
  vertexShader: 'uniform float thick; void main(){ vec3 p = position + normal * thick; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
  fragmentShader: 'uniform vec3 color; void main(){ gl_FragColor = vec4(color, 1.0); }',
  side: THREE.BackSide,
});
const SKIN = '#f6dcc8', HAIR = '#1f1a22';

function part(geo, color, opts = {}) {
  const m = new THREE.Mesh(geo, toon(color, opts));
  m.castShadow = true;
  if (opts.outline !== false) {
    const o = new THREE.Mesh(geo, OUTLINE); o.userData.noAO = true; m.add(o);
  }
  return m;
}
const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

// 软阴影圆斑
const blobTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d').createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  const ctx = c.getContext('2d'); ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const haloTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d'), g = ctx.createRadialGradient(64, 64, 4, 64, 64, 63);
  g.addColorStop(0, 'rgba(255,230,255,0.9)'); g.addColorStop(0.4, 'rgba(240,190,255,0.35)'); g.addColorStop(1, 'rgba(240,190,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

// ---------------------------------------------------------------- 发型
const HAIRSTYLE = {
  baoyu: 'boy', daiyu: 'twinbuns', baochai: 'highbun', yuanchun: 'phoenix', tanchun: 'highbun', xiangyun: 'tomboy',
  miaoyu: 'nun', yingchun: 'lowbun', xichun: 'lowbun', xifeng: 'ornate', qiaojie: 'child', liwan: 'widow', keqing: 'loose',
};

function buildHair(head, style, colors) {
  const H = HAIR;
  // 后脑 + 刘海（留出脸）
  const back = part(new THREE.SphereGeometry(0.352, 24, 16, Math.PI * 5 / 6, Math.PI * 4 / 3, 0, Math.PI * 0.72), H);
  back.position.set(0, 0.31, -0.01); head.add(back);
  const fringe = part(new THREE.SphereGeometry(0.356, 24, 10, Math.PI / 6, Math.PI * 2 / 3, 0, Math.PI * (style === 'boy' ? 0.24 : 0.33)), H, { outline: false });
  fringe.position.set(0, 0.31, -0.005); head.add(fringe);
  const gold = '#d9a83a';
  const add = (geo, color, x, y, z, rx = 0, ry = 0, rz = 0, opts) => { const m = part(geo, color, opts); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); head.add(m); return m; };
  const sideLocks = () => { for (const sx of [-1, 1]) add(new THREE.CapsuleGeometry(0.05, 0.3, 4, 8), H, sx * 0.29, 0.13, 0.06, 0, 0, sx * 0.08); };
  const tassel = (x, y, z) => {   // 步摇：会摆的珠串
    const t = new THREE.Group(); t.position.set(x, y, z);
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 4).translate(0, -0.07, 0), toon(gold, { outline: false }));
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6).translate(0, -0.15, 0), toon('#f2efe6', { outline: false }));
    t.add(s, b); head.add(t); head.userData.tassels = (head.userData.tassels || []).concat(t);
  };
  switch (style) {
    case 'boy':
      add(new THREE.SphereGeometry(0.11, 12, 8), H, 0, 0.66, -0.02);
      add(new THREE.CylinderGeometry(0.08, 0.1, 0.12, 10), gold, 0, 0.73, -0.02, 0, 0, 0, { emissive: null });
      add(new THREE.SphereGeometry(0.035, 8, 6), '#c0392b', 0, 0.8, 0.02);
      { const band = add(new THREE.TorusGeometry(0.338, 0.022, 6, 28), '#b8322a', 0, 0.42, 0, Math.PI / 2 - 0.18, 0, 0, { outline: false });
        void band; }
      add(new THREE.OctahedronGeometry(0.035), '#3fb08a', 0, 0.47, 0.335);
      break;
    case 'twinbuns':
      sideLocks();
      for (const sx of [-1, 1]) {
        add(new THREE.SphereGeometry(0.11, 12, 10), H, sx * 0.22, 0.6, -0.06);
        add(new THREE.TorusGeometry(0.08, 0.035, 8, 14), H, sx * 0.25, 0.72, -0.08, 0, Math.PI / 2, sx * 0.4);
      }
      add(new THREE.SphereGeometry(0.04, 8, 6), '#e8b4c8', 0.2, 0.62, 0.08, 0, 0, 0, { outline: false });
      add(new THREE.SphereGeometry(0.035, 8, 6), '#f0f0f4', 0.25, 0.58, 0.07, 0, 0, 0, { outline: false });
      break;
    case 'highbun':
      sideLocks();
      add(new THREE.SphereGeometry(0.16, 14, 10), H, 0, 0.68, -0.08).scale.set(1, 0.85, 0.9);
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 5), gold, 0.02, 0.72, -0.08, 0, 0, 1.2, { outline: false });
      add(new THREE.SphereGeometry(0.035, 8, 6), gold, 0.2, 0.8, -0.08, 0, 0, 0, { outline: false });
      tassel(0.2, 0.78, -0.06);
      if (colors.flowerPin) add(new THREE.IcosahedronGeometry(0.05, 0), colors.flowerPin, -0.16, 0.66, 0.04);
      break;
    case 'phoenix':
      sideLocks();
      add(new THREE.SphereGeometry(0.16, 14, 10), H, 0, 0.66, -0.08);
      { const crown = add(new THREE.CylinderGeometry(0.22, 0.28, 0.22, 14, 1, true), gold, 0, 0.72, -0.04, 0, 0, 0, { emissive: '#5a3a00' }); crown.material.side = THREE.DoubleSide; }
      for (const sx of [-1, 1]) {
        add(new THREE.BoxGeometry(0.2, 0.05, 0.12), gold, sx * 0.3, 0.78, -0.02, 0, 0, sx * 0.5);
        tassel(sx * 0.33, 0.66, 0.06); tassel(sx * 0.2, 0.62, 0.18);
      }
      add(new THREE.SphereGeometry(0.05, 10, 8), '#c0392b', 0, 0.86, 0.12);
      break;
    case 'tomboy':
      sideLocks();
      add(new THREE.SphereGeometry(0.12, 12, 8), H, 0.16, 0.64, -0.1);
      add(new THREE.CapsuleGeometry(0.06, 0.3, 4, 8), H, 0.26, 0.44, -0.2, 0.3, 0, -0.4);
      add(new THREE.TorusGeometry(0.06, 0.02, 6, 12), colors.accent, 0.18, 0.62, -0.06, 0, 1, 0, { outline: false });
      break;
    case 'nun': {
      const cap = add(new THREE.SphereGeometry(0.37, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.48), '#d6d2c8', 0, 0.33, -0.02);
      cap.scale.set(1, 1.05, 1.02);
      add(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 6), '#d6d2c8', 0, 0.75, -0.02);
      for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.06, 0.5, 0.015), '#d6d2c8', sx * 0.12, 0.1, -0.33, 0.2, 0, sx * 0.1);
      break;
    }
    case 'lowbun':
    case 'widow':
      sideLocks();
      add(new THREE.SphereGeometry(0.15, 12, 10), H, 0, 0.42, -0.32).scale.set(1.1, 0.9, 0.9);
      if (style === 'widow') add(new THREE.TorusGeometry(0.336, 0.018, 6, 28), '#e8e4dc', 0, 0.45, 0, Math.PI / 2 - 0.12, 0, 0, { outline: false });
      else add(new THREE.CylinderGeometry(0.01, 0.01, 0.34, 5), colors.accent, 0.06, 0.44, -0.3, 0, 0, 1.3, { outline: false });
      break;
    case 'ornate':
      sideLocks();
      add(new THREE.SphereGeometry(0.17, 14, 10), H, 0, 0.66, -0.06);
      add(new THREE.SphereGeometry(0.12, 12, 8), H, 0, 0.84, -0.06);
      for (let i = 0; i < 5; i++) {
        const a = -0.9 + i * 0.45;
        add(new THREE.CylinderGeometry(0.01, 0.01, 0.38, 5), gold, Math.sin(a) * 0.14, 0.76, -0.04 + Math.cos(a) * 0.08, 0, 0, a * 1.4, { outline: false });
        add(new THREE.SphereGeometry(0.03, 8, 6), i % 2 ? '#f2efe6' : gold, Math.sin(a) * 0.3, 0.76 + Math.cos(a * 2) * 0.06, -0.04, 0, 0, 0, { outline: false });
      }
      add(new THREE.IcosahedronGeometry(0.06, 0), '#c0392b', -0.18, 0.7, 0.1);
      tassel(0.24, 0.7, 0.05); tassel(-0.24, 0.7, 0.05);
      break;
    case 'child':
      for (const sx of [-1, 1]) add(new THREE.SphereGeometry(0.08, 10, 8), H, sx * 0.14, 0.62, -0.02);
      add(new THREE.TorusGeometry(0.05, 0.015, 6, 12), '#e85a6a', 0.14, 0.66, 0, 0, 0.6, 0, { outline: false });
      break;
    case 'loose':
      add(new THREE.CapsuleGeometry(0.2, 0.55, 6, 12), H, 0, -0.05, -0.24, 0.12, 0, 0);
      add(new THREE.SphereGeometry(0.13, 12, 8), H, 0, 0.6, -0.12);
      add(new THREE.IcosahedronGeometry(0.06, 0), '#e38aa0', 0.16, 0.64, 0.02);
      tassel(-0.16, 0.6, 0.0);
      break;
    case 'm':
      add(new THREE.SphereGeometry(0.11, 12, 8), H, 0, 0.66, -0.04);
      add(new THREE.CylinderGeometry(0.07, 0.09, 0.1, 10), colors.accent || '#5a4a3a', 0, 0.72, -0.04);
      break;
    default:
      sideLocks();
      add(new THREE.SphereGeometry(0.14, 12, 10), H, 0, 0.64, -0.12);
  }
}

// ---------------------------------------------------------------- 道具
function buildProp(name) {
  const g = new THREE.Group();
  if (name === '花锄') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.0, 5).translate(0, 0.3, 0), toon('#7a5a3a')));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.02).translate(0, 0.82, 0.05), toon('#8a8a8a')));
    const bag = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6).translate(0, 0.7, -0.05), toon('#e8b4c8')); g.add(bag);
  } else if (name === '拂尘') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 5).translate(0, 0.1, 0), toon('#6b4a32')));
    g.add(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.38, 8).translate(0, -0.25, 0), toon('#f4f2ea')));
  } else if (name === '画笔') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 5).translate(0, 0.06, 0).rotateX(0.6), toon('#8a6a3a')));
  } else if (name === '佛手') {
    g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 0).scale(1, 1.3, 1), toon('#f0c830')));
  } else if (name === '书') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.18), toon('#3d5a80')));
  }
  return g;
}

// ---------------------------------------------------------------- 人物
export class Figure {
  /**
   * spec: { id, colors:{robe,trim,accent}, gender:'f'|'m', style?, emblem?, dream?, child?, scale?, carry? }
   */
  constructor(spec) {
    this.spec = spec;
    const c = spec.colors || { robe: '#8a6a5a', trim: '#e8dcc8', accent: '#c9a24a' };
    const dream = !!spec.dream;
    const opt = { dream };
    this.root = new THREE.Group();
    this.root.name = spec.id || 'figure';
    this.body = new THREE.Group(); this.root.add(this.body);
    const male = spec.gender === 'm';
    // 裙/袍
    const skirtPts = (male ? [[0.2, 0.82], [0.25, 0.6], [0.31, 0.3], [0.36, 0.06], [0.34, 0.02]] : [[0.19, 0.8], [0.24, 0.6], [0.33, 0.3], [0.44, 0.08], [0.43, 0.02]]).reverse();
    this.skirt = part(lathe(skirtPts), c.robe, opt);
    this.body.add(this.skirt);
    const hem = new THREE.Mesh(new THREE.TorusGeometry(male ? 0.35 : 0.435, 0.022, 6, 28).rotateX(Math.PI / 2), toon(c.trim, opt));
    hem.position.y = 0.07; this.skirt.add(hem);
    // 上衣
    this.torso = new THREE.Group(); this.torso.position.y = 0.78; this.body.add(this.torso);
    const top = part(lathe([[0.2, 0], [0.235, 0.12], [0.245, 0.25], [0.2, 0.36], [0.09, 0.42], [0.0, 0.43]]), male ? c.robe : c.trim, opt);
    this.torso.add(top);
    // 交领
    for (const [sx, z] of [[1, 0.236], [-1, 0.232]]) {
      const lap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.3, 0.02), toon(male ? c.trim : c.robe, opt));
      lap.position.set(sx * 0.065, 0.24, z); lap.rotation.set(-0.12, 0, -sx * 0.45); this.torso.add(lap);
    }
    // 腰带
    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.035, 6, 24).rotateX(Math.PI / 2), toon(c.accent, opt));
    sash.position.y = 0.02; this.torso.add(sash);
    for (const sx of [-0.05, 0.05]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.01).translate(0, -0.17, 0), toon(c.accent, opt));
      rib.position.set(sx, 0.0, 0.2); rib.rotation.x = -0.08; this.torso.add(rib);
    }
    // 手臂（宽袖）
    this.arms = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group(); pivot.position.set(sx * 0.215, 0.3, 0);
      const sleeve = part(new THREE.CylinderGeometry(0.07, male ? 0.13 : 0.16, 0.5, 12, 1, true).translate(0, -0.25, 0), male ? c.robe : c.trim, opt);
      sleeve.material = sleeve.material.clone(); sleeve.material.side = THREE.DoubleSide;
      pivot.add(sleeve);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(male ? 0.13 : 0.16, 0.018, 6, 18).rotateX(Math.PI / 2), toon(c.accent, opt));
      cuff.position.y = -0.5; pivot.add(cuff);
      const hand = part(new THREE.SphereGeometry(0.055, 10, 8), SKIN, opt); hand.position.set(0, -0.47, 0.02); pivot.add(hand);
      pivot.rotation.z = sx * 0.12;
      this.torso.add(pivot);
      this.arms.push({ pivot, hand, sx });
    }
    // 头
    this.head = new THREE.Group(); this.head.position.y = 0.42; this.torso.add(this.head);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 8), toon(SKIN, opt)); neck.position.y = 0.0; this.head.add(neck);
    const skull = part(new THREE.SphereGeometry(0.33, 24, 18), SKIN, opt); skull.position.y = 0.3; this.head.add(skull);
    this.faceStyle = spec.child ? 'child' : male ? 'm' : 'f';
    this.faceMat = new THREE.MeshToonMaterial({ map: faceTexture(this.faceStyle, '平'), transparent: true, gradientMap: grad, depthWrite: false });
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.333, 24, 18, Math.PI / 6, Math.PI * 2 / 3, Math.PI * 0.28, Math.PI * 0.42), this.faceMat);
    face.position.y = 0.3; face.renderOrder = 2; this.head.add(face);
    for (const sx of [-1, 1]) { const ear = part(new THREE.SphereGeometry(0.05, 8, 6), SKIN, opt); ear.position.set(sx * 0.325, 0.28, -0.02); this.head.add(ear); }
    buildHair(this.head, spec.style || HAIRSTYLE[spec.id] || (male ? 'm' : 'default'), c);
    // 标志物
    this.emblem = null;
    if (spec.emblem === '通灵宝玉') {
      const cord = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.008, 4, 20, Math.PI).rotateX(Math.PI * 0.62), toon('#c9a24a'));
      cord.position.set(0, 0.34, 0.02); this.torso.add(cord);
      const jade = new THREE.Mesh(new THREE.OctahedronGeometry(0.05).scale(0.8, 1.1, 0.5), new THREE.MeshStandardMaterial({ color: '#5fd0a0', emissive: '#2fb080', emissiveIntensity: 2.2, roughness: 0.2 }));
      jade.position.set(0, 0.2, 0.245); this.torso.add(jade); this.emblem = jade;
    } else if (spec.emblem === '金锁') {
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.025), new THREE.MeshStandardMaterial({ color: '#e0b040', metalness: 0.8, roughness: 0.25, emissive: '#5a3a00', emissiveIntensity: 0.4 }));
      lock.position.set(0, 0.2, 0.245); this.torso.add(lock); this.emblem = lock;
    } else if (spec.emblem === '金麒麟') {
      const q = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 0).scale(1.3, 1, 0.6), new THREE.MeshStandardMaterial({ color: '#e0b040', metalness: 0.8, roughness: 0.25 }));
      q.position.set(0.18, -0.08, 0.16); this.torso.add(q); this.emblem = q;
    }
    // 道具
    this.prop = null;
    if (['拂尘', '画笔', '佛手', '花锄'].includes(spec.emblem)) this.setProp(spec.emblem === '花锄' ? null : spec.emblem);
    // 披帛（女子）
    this.ribbons = [];
    if (!male && !spec.child && spec.style !== 'nun') {
      this.makeRibbons(c.ribbon || c.accent, dream);
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.03, 6, 20, Math.PI), toon(c.ribbon || c.accent, opt));
      arc.rotation.set(0.35, Math.PI, Math.PI); arc.scale.set(1, 1, 0.7); arc.position.set(0, 0.2, -0.06); this.torso.add(arc);
    }
    // 阴影斑、选中圈
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
    blob.position.y = 0.03; blob.userData.noAO = true; this.root.add(blob); this.blob = blob;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.66, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0, depthWrite: false }));
    ring.position.y = 0.05; ring.userData.noAO = true; this.root.add(ring); this.ring = ring;
    // 梦魂光晕
    if (dream) {
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
      halo.scale.set(2.6, 2.6, 1); halo.position.y = 1.1; halo.userData.noAO = true; this.body.add(halo); this.halo = halo;
    }
    // 情绪图标
    this.icon = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false }));
    this.icon.scale.set(0, 0, 1); this.icon.position.y = 2.25; this.icon.renderOrder = 10; this.icon.userData.noAO = true;
    this.root.add(this.icon);
    // 抱着的孩子（巧姐由奶娘抱着）
    if (spec.carry) {
      this.child = spec.carry;
      this.child.root.scale.setScalar(0.42);
      this.child.root.position.set(0, -0.02, 0.2);
      this.child.blob.visible = false;
      this.torso.add(this.child.root);
      this.pose = { ...this.pose };
    }
    const s = spec.scale || 1;
    this.root.scale.setScalar(s * (spec.child ? 0.6 : 1));
    // 动画状态
    this.seed = Math.random() * 100;
    this.phase = 0; this.walk = 0; this.speed = 0;
    this.yaw = 0; this.yawGoal = 0;
    this.pose = { lx: 0, lz: 0, rx: 0, rz: 0, bow: 0, head: 0, dip: 0, look: 0 };
    this.poseGoal = { ...this.pose };
    this.action = null;
    this.blinkT = 2 + Math.random() * 3; this.expr = '平'; this.exprT = 0;
    this.talking = 0;
    this.iconT = 0;
    if (spec.carry) { this.poseGoal.lx = this.poseGoal.rx = -0.7; this.poseGoal.lz = -0.85; this.poseGoal.rz = 0.85; }
    this.basePose = { ...this.poseGoal };
  }

  makeRibbons(color, dream) {
    const mat = new THREE.MeshToonMaterial({ color, gradientMap: grad, side: THREE.DoubleSide, transparent: dream, opacity: dream ? 0.75 : 1 });
    for (const sx of [-1, 1]) {
      const N = 9;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
      const idx = [];
      for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.castShadow = true;
      this.root.parent ? this.root.parent.add(mesh) : null;
      this.ribbons.push({ sx, N, mesh, pts: null, prev: null, anchorLocal: new THREE.Vector3(sx * 0.34, 0.92, 0.02), seg: 0.12 });
    }
  }
  attach(scene) {
    scene.add(this.root);
    for (const r of this.ribbons) scene.add(r.mesh);
  }
  detach() { this.root.parent?.remove(this.root); for (const r of this.ribbons) r.mesh.parent?.remove(r.mesh); }

  setProp(name) {
    if (this.prop) { this.prop.parent.remove(this.prop); this.prop = null; }
    if (!name) return;
    this.prop = buildProp(name);
    this.arms[1].hand.add(this.prop);
  }
  setExpression(e, secs = 3) { this.expr = e; this.exprT = secs; this.faceMat.map = faceTexture(this.faceStyle, e); if (this.child) this.child.setExpression(e, secs); }
  popIcon(expr, secs = 2.2) {
    const target = this.child || this;
    target.icon.material.map = emotionIcon(expr); target.icon.material.needsUpdate = true;
    target.iconT = secs;
  }
  setHighlight(on) { this.ring.material.opacity = on ? 0.85 : 0; }
  faceTo(x, z) { this.yawGoal = Math.atan2(x - this.root.position.x, z - this.root.position.z); }
  /** 见礼：女子万福、男子作揖 */
  greet() {
    const male = this.spec.gender === 'm';
    const pose = male ? { lx: -1.25, lz: -0.42, rx: -1.25, rz: 0.42, bow: 0.32, head: 0.12, dip: 0 }
      : { lx: -0.55, lz: -0.85, rx: -0.35, rz: -0.25, bow: 0.12, head: 0.22, dip: 0.07 };
    this.play(pose, 1.25);
  }
  gesture() { this.play({ rx: -0.9 - Math.random() * 0.4, rz: 0.3, head: -0.08 }, 0.8); }
  play(pose, secs) { this.action = { pose, t: 0, secs }; }

  update(dt, t) {
    // 走路混合
    const moving = this.speed > 0.05 ? 1 : 0;
    this.walk += (moving - this.walk) * Math.min(1, dt * 8);
    this.phase += dt * (5.2 + this.speed * 2.2) * (0.2 + this.walk);
    const w = this.walk, ph = this.phase, sn = Math.sin(ph);
    // 动作
    const goal = { ...this.basePose };
    if (this.action) {
      const a = this.action; a.t += dt;
      const k = a.t / a.secs, env = k < 0.25 ? k / 0.25 : k > 0.75 ? (1 - k) / 0.25 : 1;
      const e = env * env * (3 - 2 * env);
      for (const key in a.pose) goal[key] = this.basePose[key] + (a.pose[key] - this.basePose[key]) * e;
      if (k >= 1) this.action = null;
    }
    const kk = Math.min(1, dt * 10);
    for (const key in this.pose) this.pose[key] += ((goal[key] ?? 0) - this.pose[key]) * kk;
    const P = this.pose;
    const dreamFloat = this.spec.dream ? 0.35 + Math.sin(t * 1.4 + this.seed) * 0.12 : 0;
    this.body.position.y = Math.abs(sn) * 0.055 * w - P.dip + dreamFloat;
    this.body.rotation.z = sn * 0.045 * w;
    this.body.rotation.x = 0.06 * w + P.bow * 0.35;
    this.torso.rotation.x = P.bow * 0.65;
    this.torso.scale.y = 1 + Math.sin(t * 1.8 + this.seed) * 0.012 * (1 - w);
    this.skirt.rotation.x = -Math.sin(ph * 2) * 0.035 * w;
    this.skirt.scale.x = 1 + Math.sin(ph) * 0.025 * w;
    const [L, R] = this.arms;
    L.pivot.rotation.x = sn * 0.5 * w + P.lx; L.pivot.rotation.z = -0.12 + P.lz;
    R.pivot.rotation.x = -sn * 0.5 * w + P.rx; R.pivot.rotation.z = 0.12 + P.rz;
    // 头：说话点头 + 闲时张望
    const idleLook = Math.sin(t * 0.37 + this.seed) * 0.3 * (1 - w) * (this.talking > 0 ? 0.2 : 1);
    this.head.rotation.y = idleLook + P.look;
    this.head.rotation.x = P.head + (this.talking > 0 ? Math.max(0, Math.sin(t * 7)) * 0.07 : 0) - sn * 0.02 * w;
    this.head.rotation.z = Math.sin(t * 0.5 + this.seed) * 0.04;
    this.talking = Math.max(0, this.talking - dt);
    // 转身
    let d = this.yawGoal - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, dt * 7);
    this.root.rotation.y = this.yaw;
    // 眨眼 / 表情
    this.blinkT -= dt;
    if (this.exprT > 0) { this.exprT -= dt; if (this.exprT <= 0) this.setExpression('平', 0); }
    if (this.blinkT < 0) {
      if (this.expr === '平' || this.expr === '思') this.faceMat.map = faceTexture(this.faceStyle, '眨');
      if (this.blinkT < -0.12) { this.faceMat.map = faceTexture(this.faceStyle, this.expr); this.blinkT = 2.5 + Math.random() * 3.5; }
    }
    // 图标
    if (this.iconT > 0) {
      this.iconT -= dt;
      const life = this.iconT, s = life > 1.9 ? (2.2 - life) / 0.3 : life < 0.35 ? life / 0.35 : 1;
      const pop = s * (1 + Math.sin(Math.min(1, s) * Math.PI) * 0.25) * 0.55;
      this.icon.scale.set(pop, pop, 1);
      this.icon.position.y = 2.25 + (2.2 - life) * 0.08;
    } else this.icon.scale.set(0, 0, 1);
    // 步摇
    for (const tz of this.head.userData.tassels || []) tz.rotation.z = Math.sin(t * 3 + this.seed) * 0.15 + sn * 0.3 * w;
    if (this.halo) this.halo.material.opacity = 0.55 + Math.sin(t * 2 + this.seed) * 0.2;
    if (this.emblem && this.spec.emblem === '通灵宝玉') this.emblem.rotation.y = t * 1.5;
    if (this.child) this.child.update(dt, t);
    this.updateRibbons(dt, t);
  }

  updateRibbons(dt, t) {
    if (!this.ribbons.length || !this.root.parent) return;
    this.root.updateMatrixWorld();
    const tmp = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const wind = new THREE.Vector3(Math.sin(t * 0.7 + this.seed) * 0.6 + 0.6, 0, Math.cos(t * 0.5) * 0.4).multiplyScalar(U.uWind.value);
    const h = Math.min(dt, 1 / 30);
    for (const r of this.ribbons) {
      const anchor = r.anchorLocal.clone().applyMatrix4(this.body.matrixWorld);
      if (!r.pts) {
        r.pts = []; r.prev = [];
        for (let i = 0; i < r.N; i++) { const p = anchor.clone().add(new THREE.Vector3(0, -i * r.seg, -0.05 * i)); r.pts.push(p); r.prev.push(p.clone()); }
      }
      r.pts[0].copy(anchor); r.prev[0].copy(anchor);
      for (let i = 1; i < r.N; i++) {
        const p = r.pts[i], q = r.prev[i];
        tmp.copy(p).sub(q).multiplyScalar(0.92);
        q.copy(p);
        p.add(tmp).add(new THREE.Vector3(wind.x * 0.002, -9.8 * h * h, wind.z * 0.002));
      }
      for (let it = 0; it < 3; it++) {
        for (let i = 1; i < r.N; i++) {
          const a = r.pts[i - 1], b = r.pts[i];
          tmp.copy(b).sub(a); const L = tmp.length() || 1e-6;
          b.copy(a).addScaledVector(tmp, r.seg / L);
        }
        // 不穿进身体：保持在身体后方/外侧
        const c = new THREE.Vector3(0, 0, 0).applyMatrix4(this.root.matrixWorld);
        for (let i = 1; i < r.N; i++) {
          const p = r.pts[i]; const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), minR = 0.32 * this.root.scale.x;
          if (d < minR && p.y - c.y < 1.0 * this.root.scale.x) { p.x = c.x + dx / (d || 1) * minR; p.z = c.z + dz / (d || 1) * minR; }
        }
      }
      const pos = r.mesh.geometry.attributes.position;
      for (let i = 0; i < r.N; i++) {
        const p = r.pts[i];
        const nxt = r.pts[Math.min(i + 1, r.N - 1)], prv = r.pts[Math.max(i - 1, 0)];
        tmp.copy(nxt).sub(prv).normalize();
        side.crossVectors(tmp, up).normalize().multiplyScalar(0.065 * this.root.scale.x);
        if (side.lengthSq() < 1e-8) side.set(0.045, 0, 0);
        pos.setXYZ(i * 2, p.x + side.x, p.y + side.y, p.z + side.z);
        pos.setXYZ(i * 2 + 1, p.x - side.x, p.y - side.y, p.z - side.z);
      }
      pos.needsUpdate = true;
      r.mesh.geometry.computeVertexNormals();
      r.mesh.geometry.computeBoundingSphere();
    }
  }
}

/** 由角色数据创建人物（含巧姐的奶娘） */
export function figureFor(c) {
  if (c.id === 'qiaojie') {
    const kid = new Figure({ id: 'qiaojie', colors: c.colors, gender: 'f', child: true, emblem: '佛手', style: 'child' });
    kid.setProp('佛手');
    return new Figure({ id: 'nanny', colors: { robe: '#6a7a8c', trim: '#d8d2c4', accent: '#8a7a5a' }, gender: 'f', style: 'lowbun', carry: kid });
  }
  return new Figure({ id: c.id, colors: c.colors, gender: c.gender, emblem: c.emblem, dream: c.dream });
}
