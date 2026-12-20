// 粒子：镜头附近飘落的秋叶、葬花冢的桃花瓣、太虚幻境的流光。
import * as THREE from 'three';
import { U } from '../engine/env.js';
import { visualH as groundH } from './terrain.js';

function leafGeo() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.1); s.quadraticCurveTo(0.08, 0, 0, 0.12); s.quadraticCurveTo(-0.08, 0, 0, -0.1);
  return new THREE.ShapeGeometry(s, 3);
}

class Fall {
  constructor(count, colors, { area = 36, height = 16, size = 1, center = null, fallSpeed = 0.6 } = {}) {
    this.n = count; this.area = area; this.height = height; this.center = center; this.fall = fallSpeed;
    this.mesh = new THREE.InstancedMesh(leafGeo().scale(size, size, size), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), count);
    this.mesh.userData.noAO = true; this.mesh.frustumCulled = false; this.mesh.castShadow = false;
    this.p = []; const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      this.p.push({ x: 0, y: 0, z: 0, ph: Math.random() * 100, spin: (Math.random() - 0.5) * 4, rx: Math.random() * 6, ry: Math.random() * 6, rest: 0, init: false });
      this.mesh.setColorAt(i, c.set(colors[i % colors.length]).multiplyScalar(0.85 + Math.random() * 0.3));
    }
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.s = new THREE.Vector3(1, 1, 1); this.v = new THREE.Vector3();
  }
  spawn(p, cx, cz, top) {
    const c = this.center;
    const ax = c ? c[0] : cx, az = c ? c[1] : cz;
    p.x = ax + (Math.random() - 0.5) * this.area; p.z = az + (Math.random() - 0.5) * this.area;
    p.y = top ? groundH(p.x, p.z) + this.height * (0.6 + Math.random() * 0.4) : groundH(p.x, p.z) + Math.random() * this.height;
    p.rest = 0;
  }
  update(dt, cx, cz) {
    const wind = U.uWind.value, t = U.uTime.value;
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i];
      if (!p.init) { this.spawn(p, cx, cz, false); p.init = true; }
      const gy = Math.max(groundH(p.x, p.z), 0.02);
      if (p.y <= gy + 0.03) {
        p.rest += dt;
        if (p.rest > 4) this.spawn(p, cx, cz, true);
      } else {
        p.y -= this.fall * dt * (0.7 + Math.sin(p.ph + t) * 0.3);
        p.x += (Math.sin(t * 0.8 + p.ph) * 0.6 + wind * 0.8) * dt;
        p.z += Math.cos(t * 0.6 + p.ph * 1.3) * 0.4 * dt;
        p.rx += p.spin * dt; p.ry += p.spin * 0.7 * dt;
      }
      if (!this.center && (Math.abs(p.x - cx) > this.area * 0.7 || Math.abs(p.z - cz) > this.area * 0.7)) this.spawn(p, cx, cz, true);
      const flat = p.y <= gy + 0.03;
      this.e.set(flat ? -Math.PI / 2 : p.rx, p.ry, 0);
      this.q.setFromEuler(this.e);
      this.m.compose(this.v.set(p.x, Math.max(p.y, gy + 0.03), p.z), this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class Particles {
  constructor(scene) {
    this.leaves = new Fall(420, ['#c2452d', '#d8632c', '#e39a3a', '#e9c23e', '#b8352a', '#a8803a'], { area: 46, height: 14, size: 1.6, fallSpeed: 0.7 });
    this.petals = new Fall(120, ['#f2b8c6', '#f7d0da', '#ffffff'], { area: 9, height: 5, size: 0.9, center: [-15, 48], fallSpeed: 0.4 });
    scene.add(this.leaves.mesh, this.petals.mesh);
  }
  update(dt, target) {
    this.leaves.update(dt, target.x, target.z);
    this.petals.update(dt, target.x, target.z);
  }
}

// ---------------------------------------------------------------- 流光（点精灵）
export function sparkles(count, center, radius, height, color = '#ffd6f4') {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(count * 3), ph = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * radius;
    pos.set([center[0] + Math.cos(a) * r, center[1] + Math.random() * height, center[2] + Math.sin(a) * r], i * 3);
    ph[i] = Math.random() * 100;
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uColor: { value: new THREE.Color(color) } },
    vertexShader: `attribute float ph; uniform float uTime; varying float vA;
      void main(){ vec3 p = position; p.y += sin(uTime * 0.5 + ph) * 0.8; p.x += sin(uTime * 0.3 + ph * 2.0) * 0.5;
        vA = 0.5 + 0.5 * sin(uTime * 2.0 + ph * 3.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = (40.0 / -mv.z) * (0.6 + vA); }`,
    fragmentShader: `uniform vec3 uColor; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(uColor * (1.2 + vA), a * (0.35 + vA * 0.65)); }`,
  });
  const p = new THREE.Points(g, m); p.userData.noAO = true; p.frustumCulled = false;
  return p;
}
