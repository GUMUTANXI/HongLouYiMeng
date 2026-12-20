// 天空、太阳、环境光、雾、云、夜空。改编自 threejs-scene starter（MIT），
// 改为按游戏时辰连续插值：晨 → 昼 → 暮 → 夜，另有太虚幻境的「梦」光照。
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

export const U = {
  uTime: { value: 0 },
  uWind: { value: 0.6 },
  uNight: { value: 0 },
  uDream: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.5) },
};

// 深秋配色：日光偏暖，雾带一点青灰，夜晚偏靛蓝
export const PRESETS = {
  dawn:  { skyEl: 4, el: 12, az: 110, sunI: 3.0, sunC: '#ffc59a', hemiS: '#e9c7b0', hemiG: '#4a4032', hemiI: 0.32, envI: 0.35,
    turb: 6, ray: 2.2, mie: 0.006, mieG: 0.85, fogC: '#d9b9a2', fogD: 0.0026, exp: 0.62, night: 0.15, cloudLit: '#ffd8c0', cloudShade: '#a49aa6', cloudA: 0.6 },
  day:   { skyEl: 38, el: 44, az: 160, sunI: 3.6, sunC: '#fff0d8', hemiS: '#d6e2f0', hemiG: '#5e5a40', hemiI: 0.34, envI: 0.38,
    turb: 3.2, ray: 1.3, mie: 0.004, mieG: 0.8, fogC: '#c9d3d8', fogD: 0.0018, exp: 0.56, night: 0, cloudLit: '#ffffff', cloudShade: '#bcc3cc', cloudA: 0.62 },
  dusk:  { skyEl: 3, el: 11, az: 250, sunI: 3.4, sunC: '#ff9e5c', hemiS: '#f0b894', hemiG: '#4a3428', hemiI: 0.3, envI: 0.35,
    turb: 7, ray: 2.8, mie: 0.008, mieG: 0.88, fogC: '#d89a7c', fogD: 0.0028, exp: 0.66, night: 0.25, cloudLit: '#ffc08a', cloudShade: '#8a7480', cloudA: 0.66 },
  night: { skyEl: -14, el: 52, az: 200, sunI: 0.75, sunC: '#a8bcff', hemiS: '#3a4c7a', hemiG: '#141824', hemiI: 0.6, envI: 0.3,
    turb: 2, ray: 0.6, mie: 0.002, mieG: 0.8, fogC: '#16213a', fogD: 0.0028, exp: 1.15, night: 1, cloudLit: '#3e4b68', cloudShade: '#151c2c', cloudA: 0.42 },
  dream: { skyEl: 8, el: 34, az: 200, sunI: 2.6, sunC: '#ffd9ec', hemiS: '#d9c2f0', hemiG: '#3a2a4a', hemiI: 0.38, envI: 0.42,
    turb: 1.4, ray: 3.2, mie: 0.01, mieG: 0.9, fogC: '#cdb6dc', fogD: 0.0035, exp: 0.5, night: 0.12, cloudLit: '#fff2fb', cloudShade: '#b8a0cc', cloudA: 0.8 },
};
const NUM = ['skyEl', 'el', 'az', 'sunI', 'hemiI', 'envI', 'turb', 'ray', 'mie', 'mieG', 'fogD', 'exp', 'night', 'cloudA'];
const COL = ['sunC', 'hemiS', 'hemiG', 'fogC', 'cloudLit', 'cloudShade'];

export function dirFrom(el, az) {
  const e = THREE.MathUtils.degToRad(el), a = THREE.MathUtils.degToRad(az);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

function cloudLayer(height, size) {
  const g = new THREE.PlaneGeometry(size, size);
  g.rotateX(Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: U.uTime, uWind: U.uWind, uLit: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uA: { value: 0.7 }, uScale: { value: 9 / size } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float uTime, uWind, uA, uScale; uniform vec3 uLit, uShade; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(h(i), h(i+vec2(1,0)), u.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), u.x), u.y); }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++){ s += a * n(p); p = p * 2.07 + 13.1; a *= 0.5; } return s; }
      void main(){
        vec2 p = vW.xz * uScale + vec2(uTime * (0.004 + uWind * 0.012), uTime * 0.002);
        vec2 q = vec2(fbm(p), fbm(p + 5.2));
        float d = fbm(p + q * 1.3);
        float c = smoothstep(0.44, 0.72, d);
        float edge = smoothstep(0.44, 0.56, d) - smoothstep(0.56, 0.86, d);
        float fade = 1.0 - smoothstep(0.15, 0.48, length(vW.xz - cameraPosition.xz) * uScale / 9.0);
        vec3 col = mix(uShade, uLit, clamp(0.35 + edge * 0.9 + (1.0 - c) * 0.4, 0.0, 1.0));
        gl_FragColor = vec4(col, c * fade * uA);
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.position.y = height; mesh.renderOrder = -1; mesh.frustumCulled = false; mesh.userData.noAO = true;
  return mesh;
}

function nightDome(radius) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, transparent: true, fog: false, uniforms: { uNight: U.uNight },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uNight; varying vec3 vD;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main(){
        float y = max(vD.y, 0.0);
        vec3 col = mix(vec3(0.08, 0.1, 0.2), vec3(0.01, 0.015, 0.05), pow(y, 0.5));
        col += vec3(0.18, 0.12, 0.1) * pow(1.0 - y, 8.0);
        vec3 c = floor(vD * 700.0);
        col += vec3(0.85, 0.85, 1.0) * step(0.997, h(c)) * smoothstep(0.05, 0.3, y) * (0.4 + 0.6 * h(c + 1.0));
        // 一轮淡月
        vec3 md = normalize(vec3(-0.4, 0.55, -0.7));
        float mo = smoothstep(0.9993, 0.9996, dot(vD, md));
        col += vec3(1.0, 0.95, 0.82) * (mo * 1.6 + pow(max(dot(vD, md), 0.0), 400.0) * 0.6);
        gl_FragColor = vec4(col, uNight);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), m);
  mesh.renderOrder = -2; mesh.frustumCulled = false; mesh.userData.noAO = true;
  return mesh;
}

export function createEnvironment(renderer, scene, { preset = 'day', scale = 140 } = {}) {
  const far = scale * 30;
  const sky = new Sky(); sky.scale.setScalar(far * 0.95); sky.renderOrder = -3; sky.frustumCulled = false; sky.userData.noAO = true; scene.add(sky);
  const dome = nightDome(far * 0.9); scene.add(dome);
  const clouds = cloudLayer(scale * 2.2, far * 2.0); scene.add(clouds);

  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.06;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = scale * 6;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.5); scene.add(hemi);
  scene.fog = new THREE.FogExp2(0xc9d3d8, 0.003);

  const envScene = new THREE.Scene();
  const envSky = new Sky(); envSky.scale.setScalar(far * 0.5); envScene.add(envSky);
  const envGround = new THREE.Mesh(new THREE.CircleGeometry(far * 0.4, 32), new THREE.MeshBasicMaterial({ color: 0x5a5a40 }));
  envGround.rotation.x = -Math.PI / 2; envGround.position.y = -2; envScene.add(envGround);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;

  const cur = structuredClone(PRESETS[preset]);
  for (const k of COL) cur[k] = new THREE.Color(PRESETS[preset][k]);
  let envDirty = true, ticks = 0, lastKey = '';

  function apply() {
    const sd = dirFrom(cur.skyEl, cur.az);
    for (const s of [sky, envSky]) {
      const u = s.material.uniforms;
      u.turbidity.value = cur.turb; u.rayleigh.value = cur.ray; u.mieCoefficient.value = cur.mie; u.mieDirectionalG.value = cur.mieG;
      u.sunPosition.value.copy(sd);
    }
    U.uSunDir.value.copy(dirFrom(cur.el, cur.az));
    sun.color.copy(cur.sunC); sun.intensity = cur.sunI;
    hemi.color.copy(cur.hemiS); hemi.groundColor.copy(cur.hemiG); hemi.intensity = cur.hemiI;
    scene.fog.color.copy(cur.fogC); scene.fog.density = cur.fogD;
    renderer.toneMappingExposure = cur.exp;
    U.uNight.value = cur.night;
    scene.environmentIntensity = cur.envI;
    const cu = clouds.material.uniforms;
    cu.uLit.value.copy(cur.cloudLit); cu.uShade.value.copy(cur.cloudShade); cu.uA.value = cur.cloudA;
    envGround.material.color.setRGB(0.36, 0.34, 0.24).multiplyScalar(1 - cur.night * 0.9);
    sky.visible = cur.night < 0.995;
  }
  function regenEnv() {
    envRT?.dispose();
    envRT = pmrem.fromScene(envScene, 0, 1, far);
    scene.environment = envRT.texture;
  }

  // 把两个预设按比例混合进 cur
  const tmpC = new THREE.Color();
  function blend(a, b, k) {
    const A = PRESETS[a], B = PRESETS[b];
    for (const n of NUM) cur[n] = THREE.MathUtils.lerp(A[n], B[n], k);
    for (const c of COL) cur[c].set(A[c]).lerp(tmpC.set(B[c]), k);
  }

  // 游戏时刻（0..24 小时）→ 光照
  function forHour(h, dream = 0) {
    const ss = (e0, e1, x) => THREE.MathUtils.smoothstep(x, e0, e1);
    if (h >= 4.5 && h < 7) blend('night', 'dawn', ss(4.5, 6, h));
    else if (h >= 7 && h < 9) blend('dawn', 'day', ss(7, 9, h));
    else if (h >= 9 && h < 16) { blend('day', 'day', 0); cur.az = 120 + (h - 9) * 14; cur.el = 30 + Math.sin((h - 9) / 7 * Math.PI) * 18; cur.skyEl = cur.el - 6; }
    else if (h >= 16 && h < 18.3) blend('day', 'dusk', ss(16, 18.3, h));
    else if (h >= 18.3 && h < 20) blend('dusk', 'night', ss(18.3, 20, h));
    else blend('night', 'night', 0);
    if (dream > 0) {
      const D = PRESETS.dream;
      for (const n of NUM) cur[n] = THREE.MathUtils.lerp(cur[n], D[n], dream);
      for (const c of COL) cur[c].lerp(tmpC.set(D[c]), dream);
    }
    U.uDream.value = dream;
    apply();
    const key = `${Math.round(h * 4)}-${Math.round(dream * 10)}`;
    if (key !== lastKey) { lastKey = key; envDirty = true; }
  }

  forHour(10); regenEnv();

  return {
    sun, hemi, forHour, cur,
    update(camera, target) {
      if (envDirty && ++ticks % 4 === 0) { regenEnv(); envDirty = false; }
      const half = THREE.MathUtils.clamp(camera.position.distanceTo(target) * 0.75, 30, 120);
      const sc = sun.shadow.camera;
      if (sc.right !== half) { sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.updateProjectionMatrix(); }
      const texel = (2 * half) / sun.shadow.mapSize.x;
      sun.target.position.set(Math.round(target.x / texel) * texel, target.y, Math.round(target.z / texel) * texel);
      sun.position.copy(sun.target.position).addScaledVector(U.uSunDir.value, 160);
      sun.target.updateMatrixWorld();
      dome.position.copy(camera.position);
    },
  };
}
