// 渲染器、相机支架、后期处理（AO → 泛光 → 移轴 → 色调映射 → 宣纸调色）、画质分档。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { HorizontalTiltShiftShader } from 'three/addons/shaders/HorizontalTiltShiftShader.js';
import { VerticalTiltShiftShader } from 'three/addons/shaders/VerticalTiltShiftShader.js';
import { U } from './env.js';

const params = new URLSearchParams(location.search);

// 宣纸调色：暖色分离色调 + 暗角 + 细颗粒 + 梦境时的粉紫晕
const PaperGrade = {
  uniforms: { tDiffuse: { value: null }, uTime: U.uTime, uNight: U.uNight, uDream: U.uDream, uVig: { value: 0.32 }, uFade: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uNight, uDream, uVig, uFade; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299,0.587,0.114));
      // 暗部偏黛青、亮部偏暖黄
      vec3 shadow = vec3(0.86, 0.95, 1.05), high = vec3(1.05, 1.0, 0.9);
      c *= mix(shadow, high, smoothstep(0.15, 0.85, l));
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.35);                         // S 曲线提对比
      c = mix(c, vec3(l) * vec3(1.02,1.0,0.95), 0.05);                  // 略降饱和，像设色画
      c = mix(c, c * vec3(1.05, 0.94, 1.1), uDream * 0.6);
      vec2 d = vUv - 0.5; float v = 1.0 - dot(d, d) * uVig * 2.2;
      c *= mix(v, v * 0.92, uNight);
      c += (h(vUv * 931.0 + fract(uTime)) - 0.5) * 0.018;               // 纸面颗粒
      c = mix(c, vec3(0.96, 0.93, 0.86), uFade);                        // 转场：淡入宣纸白
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: params.has('shot') });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  let pixelRatio = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.5, 5000);

  // three r187 的钩子叫 _overrideVisibility；精灵、水面、粒子、描边不参与 AO（否则会出现深色方块）
  class SelectiveGTAO extends GTAOPass {
    _overrideVisibility() {
      super._overrideVisibility();
      const cache = this._visibilityCache;
      this.scene.traverse((o) => { if ((o.userData.noAO || o.isSprite) && o.visible) { o.visible = false; cache.push(o); } });
    }
  }
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const gtao = new SelectiveGTAO(scene, camera, size.x, size.y);
  gtao.updateGtaoMaterial({ radius: 1.2, distanceExponent: 1.4, thickness: 1.5, scale: 1.0, samples: 12 });
  gtao.updatePdMaterial({ radius: 5, rings: 2, samples: 12 });
  gtao.blendIntensity = 0.85;
  composer.addPass(gtao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.15, 0.55, 0.88);
  composer.addPass(bloom);
  const tiltH = new ShaderPass(HorizontalTiltShiftShader);
  const tiltV = new ShaderPass(VerticalTiltShiftShader);
  composer.addPass(tiltH); composer.addPass(tiltV);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(PaperGrade);
  composer.addPass(grade);

  const tilt = { focus: 0.48, amount: 2.2 };
  function applyTilt() {
    tiltH.uniforms.h.value = tilt.amount / innerWidth;
    tiltV.uniforms.v.value = tilt.amount / innerHeight;
    tiltH.uniforms.r.value = tiltV.uniforms.r.value = tilt.focus;
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelRatio); renderer.setSize(innerWidth, innerHeight, false);
    composer.setPixelRatio(pixelRatio); composer.setSize(innerWidth, innerHeight);
    applyTilt();
  }
  addEventListener('resize', resize);

  // 画质分档：连续 3 秒低于 40fps 自动降一档
  const TIERS = ['high', 'balanced', 'fast'];
  let quality = TIERS.includes(params.get('quality')) ? params.get('quality') : 'high';
  function setQuality(q) {
    quality = q;
    pixelRatio = q === 'high' ? Math.min(devicePixelRatio, 2) : q === 'balanced' ? Math.min(devicePixelRatio, 1.5) : 1;
    gtao.enabled = q !== 'fast';
    resize();
  }
  setQuality(quality);
  const perf = { sum: 0, n: 0, since: 0 };
  function watch(dt, now) {
    if (params.has('quality') || dt > 0.25) return;
    perf.sum += dt; perf.n++;
    if (now - perf.since > 3 && perf.n > 60) {
      if (perf.sum / perf.n > 1 / 40 && quality !== 'fast') setQuality(TIERS[TIERS.indexOf(quality) + 1]);
      perf.sum = 0; perf.n = 0; perf.since = now;
    }
  }

  function render(dt, now, dist = 50) {
    tilt.amount = 3.0 * Math.min(1, Math.max(0.2, (dist - 6) / 26)) * Math.min(1, Math.max(0.25, 70 / dist)); applyTilt();
    const night = U.uNight.value;
    bloom.strength = 0.14 + 0.55 * night + 0.1 * U.uDream.value;
    bloom.threshold = 0.88 - 0.18 * night;
    composer.render(dt);
    watch(dt, now);
  }

  return { renderer, scene, camera, composer, bloom, gtao, grade, tilt, applyTilt, render, setQuality, get quality() { return quality; } };
}

// ---------------------------------------------------------------- 相机支架
// 斜俯视跟随：yaw 可按 45° 旋转，distance 可缩放，flyTo 做弧线转场
export class CameraRig {
  constructor(camera, dom) {
    this.camera = camera;
    this.target = new THREE.Vector3(0, 0, 40);
    this.goal = this.target.clone();
    this.yaw = 0; this.yawGoal = 0;
    this.pitch = 0.92; this.pitchGoal = 0.92;
    this.dist = 54; this.distGoal = 54;
    this.min = 12; this.max = 150;
    this.follow = null;     // 一个有 position 的对象
    this.lift = 1.2; this.liftGoal = 1.2;   // 注视点高出跟随对象多少（抬高 = 人物落在画面偏下，看得更远）
    this.flight = null;
    this.locked = false;
    dom.addEventListener('wheel', (e) => {
      if (this.locked) return;
      this.distGoal = THREE.MathUtils.clamp(this.distGoal * (1 + Math.sign(e.deltaY) * 0.12), this.min, this.max);
    }, { passive: true });
    let drag = null;
    dom.addEventListener('pointerdown', (e) => { if (e.button === 2) drag = { x: e.clientX, y: e.clientY, yaw: this.yawGoal, pitch: this.pitchGoal }; });
    addEventListener('pointermove', (e) => {
      if (!drag || !(e.buttons & 2)) { drag = null; return; }
      this.yawGoal = drag.yaw - (e.clientX - drag.x) * 0.006;
      this.pitchGoal = THREE.MathUtils.clamp(drag.pitch + (e.clientY - drag.y) * 0.004, 0.45, 1.3);
    });
    addEventListener('pointerup', () => { drag = null; });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  rotate(steps) { this.yawGoal += steps * Math.PI / 4; }
  // 屏幕方向 → 世界方向（供 WASD 使用）
  forward() { return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  right() { return new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); }
  flyTo(pos, { dist, pitch, secs = 2.4, onDone } = {}) {
    this.flight = { from: this.target.clone(), to: new THREE.Vector3(...pos), d0: this.dist, d1: dist ?? this.distGoal,
      p0: this.pitch, p1: pitch ?? this.pitchGoal, t: 0, secs, onDone };
  }
  update(dt) {
    const k = 1 - Math.pow(0.0015, dt);
    if (this.flight) {
      const f = this.flight;
      f.t += dt / f.secs;
      const e = f.t >= 1 ? 1 : (f.t < 0.5 ? 4 * f.t ** 3 : 1 - Math.pow(-2 * f.t + 2, 3) / 2);
      this.target.lerpVectors(f.from, f.to, e);
      const lift = Math.sin(Math.PI * e) * Math.min(f.from.distanceTo(f.to) * 0.35, 40);
      this.dist = THREE.MathUtils.lerp(f.d0, f.d1, e) + lift;
      this.pitch = THREE.MathUtils.lerp(f.p0, f.p1, e);
      if (f.t >= 1) { this.flight = null; this.distGoal = f.d1; this.pitchGoal = f.p1; this.goal.copy(f.to); f.onDone?.(); }
    } else {
      this.lift += (this.liftGoal - this.lift) * k * 0.4;
      if (this.follow) this.goal.copy(this.follow.position).add(new THREE.Vector3(0, this.lift, 0));
      this.target.lerp(this.goal, k);
      this.dist += (this.distGoal - this.dist) * k;
      this.pitch += (this.pitchGoal - this.pitch) * k;
    }
    this.yaw += (this.yawGoal - this.yaw) * k;
    const c = this.camera, cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    c.position.set(this.target.x + Math.sin(this.yaw) * cp * this.dist, this.target.y + sp * this.dist,
      this.target.z + Math.cos(this.yaw) * cp * this.dist);
    c.lookAt(this.target);
  }
}
