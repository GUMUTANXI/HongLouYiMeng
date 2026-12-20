// 空中楼阁：岛缘山崖的岩块、脚下云海、环岛云团、西崖瀑布。
import * as THREE from 'three';
import { U } from '../engine/env.js';
import { canvasTex, rng } from '../engine/kit.js';
import { rockGeo } from './architecture.js';
import { ISLAND, islandD } from './terrain.js';

function puffTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    const R = rng(17);
    for (let i = 0; i < 34; i++) {
      const x = w / 2 + (R() - 0.5) * w * 0.55, y = h * 0.55 + (R() - 0.5) * h * 0.28, r = 28 + R() * 58;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.42)'); g.addColorStop(0.6, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
  });
}

export function buildSky(scene) {
  const group = new THREE.Group();
  // ---- 云海（不透明，挡住下面的一切）
  const seaM = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uLit: { value: new THREE.Color('#ffffff') }, uShade: { value: new THREE.Color('#b8bcc8') }, uNight: { value: 0 },
    }]),
    vertexShader: `varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime, uNight; uniform vec3 uLit, uShade; varying vec3 vW;
      #include <fog_pars_fragment>
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),u.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x), u.y); }
      float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.1; a*=0.5; } return s; }
      void main(){
        vec2 p = vW.xz * 0.018 + vec2(uTime * 0.006, uTime * 0.003);
        float d = fbm(p + fbm(p * 1.7 + 3.0) * 0.8);
        float hi = smoothstep(0.35, 0.8, d);
        vec3 col = mix(uShade, uLit, hi);
        col = mix(col * 0.85, col, smoothstep(0.2, 0.6, fbm(p * 3.1 - uTime * 0.01)));
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }`,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), seaM);
  sea.position.y = -9; sea.userData.noAO = true; sea.renderOrder = -1;
  group.add(sea);

  // ---- 环岛云团（精灵）
  const tex = puffTex();
  const puffs = [];
  const R = rng(99);
  for (let i = 0; i < 130; i++) {
    const a = R() * Math.PI * 2;
    // 在岛缘外侧一圈：沿圆角矩形放置
    let x = Math.cos(a) * (ISLAND.hx + 4), z = ISLAND.cz + Math.sin(a) * (ISLAND.hz + 4);
    x = Math.max(-ISLAND.hx - 2, Math.min(ISLAND.hx + 2, x)) + Math.cos(a) * (4 + R() * 26);
    z = Math.max(ISLAND.cz - ISLAND.hz - 2, Math.min(ISLAND.cz + ISLAND.hz + 2, z)) + Math.sin(a) * (4 + R() * 26);
    const near = R() < 0.35;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: near ? 0.75 : 0.95, fog: true }));
    const sc = near ? 16 + R() * 16 : 26 + R() * 40;
    s.scale.set(sc, sc * 0.5, 1);
    s.position.set(x, near ? -1 - R() * 3 : -4 - R() * 6, z);
    s.userData = { noAO: true, a, base: s.position.clone(), sp: (R() - 0.5) * 0.04, ph: R() * 10 };
    puffs.push(s); group.add(s);
  }

  // ---- 贴着岛缘升起的薄雾（低、淡、多）
  for (let i = 0; i < 4000 && puffs.length < 220; i++) {
    const x = (R() - 0.5) * 2 * (ISLAND.hx + 10), z = ISLAND.cz + (R() - 0.5) * 2 * (ISLAND.hz + 10);
    const d = islandD(x, z);
    if (d < 1 || d > 9) continue;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.55 + R() * 0.25, fog: true }));
    const sc = 12 + R() * 14; s.scale.set(sc, sc * 0.45, 1);
    s.position.set(x, -2.5 + R() * 3.5, z);
    s.userData = { noAO: true, base: s.position.clone(), ph: R() * 10 };
    puffs.push(s); group.add(s);
  }

  // ---- 岛缘碎岩（悬在崖边下方）
  const rg = rockGeo(7, 1, 1);
  const rm = new THREE.MeshStandardMaterial({ color: '#5f5347', roughness: 0.95, flatShading: true });
  const rocks = new THREE.InstancedMesh(rg, rm, 120);
  let k = 0;
  for (let i = 0; i < 4000 && k < 120; i++) {
    const x = (R() - 0.5) * 2 * (ISLAND.hx + 6), z = ISLAND.cz + (R() - 0.5) * 2 * (ISLAND.hz + 6);
    const d = islandD(x, z);
    if (d < 0.5 || d > 4) continue;
    if (Math.hypot(x - ISLAND.waterfall[0], z - ISLAND.waterfall[1]) < 9) continue;
    const s = 0.9 + R() * 1.8;
    rocks.setMatrixAt(k++, new THREE.Matrix4().compose(new THREE.Vector3(x, -3.5 - R() * 5, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 3, R() * 3, R() * 3)), new THREE.Vector3(s, s * (1.2 + R()), s)));
  }
  rocks.count = k; rocks.castShadow = true; group.add(rocks);

  // ---- 西崖瀑布：沁芳溪出园后泻入云海
  const fallTex = canvasTex(64, 256, (ctx, w, h) => {
    for (let x = 0; x < w; x += 2) { ctx.fillStyle = `rgba(235,245,250,${0.25 + Math.random() * 0.6})`; ctx.fillRect(x, 0, 1.6, h); }
  });
  fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping; fallTex.repeat.set(1, 2);
  const fallM = new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  const fallGeo = new THREE.PlaneGeometry(5.2, 16, 1, 12);
  const fp = fallGeo.attributes.position;
  for (let i = 0; i < fp.count; i++) { const y = fp.getY(i); fp.setZ(i, Math.pow((8 - y) / 16, 2) * 5); }
  const fall = new THREE.Mesh(fallGeo, fallM);
  fall.rotation.y = -Math.PI / 2; fall.position.set(ISLAND.waterfall[0], -7.8, ISLAND.waterfall[1]);
  fall.userData.noAO = true; group.add(fall);
  for (let i = 0; i < 6; i++) {   // 瀑布底部水雾
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.8 }));
    s.scale.set(10 + i * 2, 5 + i, 1); s.position.set(ISLAND.waterfall[0] - 4 - i * 1.5, -8 + i * 0.3, ISLAND.waterfall[1] + (i - 3) * 1.5);
    s.userData.noAO = true; group.add(s); puffs.push(s);
  }

  scene.add(group);
  const lit = new THREE.Color(), tmp = new THREE.Color();
  return {
    group,
    update(dt, env) {
      const t = U.uTime.value;
      seaM.uniforms.uTime.value = t;
      fallTex.offset.y -= dt * 1.1;
      const c = env.cur;
      // 云色：白天近白、黄昏染暖、夜里靛蓝；越往远处越接近雾色
      lit.copy(c.cloudLit).lerp(tmp.set('#fffaf2'), 0.55 * (1 - c.night));
      seaM.uniforms.uLit.value.copy(lit).multiplyScalar(1.05 - 0.6 * c.night);
      seaM.uniforms.uShade.value.copy(lit).lerp(c.cloudShade, 0.45).lerp(c.fogC, 0.15).multiplyScalar(1 - 0.45 * c.night);
      for (const s of puffs) {
        if (s.userData.base) {
          s.position.x = s.userData.base.x + Math.sin(t * 0.05 + s.userData.ph) * 3;
          s.position.y = s.userData.base.y + Math.sin(t * 0.3 + s.userData.ph) * 0.4;
        }
        s.material.color.copy(lit).multiplyScalar(1 - 0.6 * c.night);
      }
    },
  };
}
