// 玩家：WASD / 点击移动，带碰撞；可在园中与太虚幻境间切换。
import * as THREE from 'three';
import { TAIXU } from '../world/layout.js';
import { COLLIDERS } from '../world/buildings.js';
import { groundH, walkH } from '../world/terrain.js';
import { routePoint } from './nav.js';

const KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const OPP = { KeyW: 'KeyS', KeyS: 'KeyW', KeyA: 'KeyD', KeyD: 'KeyA', ArrowUp: 'ArrowDown', ArrowDown: 'ArrowUp', ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' };

export class Player {
  constructor(figure, scene, rig, treeColliders) {
    this.fig = figure; figure.attach(scene);
    this.pos = figure.root.position;
    this.rig = rig;
    this.trees = treeColliders;
    this.held = new Set();
    this.run = false;
    this.route = [];
    this.enabled = true;
    this.inDream = false;
    addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.altKey || e.ctrlKey || e.metaKey) { this.held.clear(); return; }
      if (KEYS[e.code]) { this.held.delete(OPP[e.code]); this.held.add(e.code); this.route = []; }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.run = true;
    });
    addEventListener('keyup', (e) => {
      this.held.delete(e.code);
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.run = false;
    });
    addEventListener('blur', () => { this.held.clear(); this.run = false; });
    document.addEventListener('visibilitychange', () => this.held.clear());
  }

  place(x, z) { this.pos.set(x, 0, z); this.snapY(); }
  snapY() {
    if (this.inDream) { this.pos.y = TAIXU.y + 0.6; return; }
    this.pos.y = walkH(this.pos.x, this.pos.z) ?? Math.max(groundH(this.pos.x, this.pos.z), 0.3);
  }
  walkTo(x, z) {
    if (this.inDream) { this.route = [[x, z]]; return; }
    // 直线可走就直接走，否则沿路网
    const d = Math.hypot(x - this.pos.x, z - this.pos.z), n = Math.ceil(d / 0.8);
    let clear = true;
    for (let i = 1; i <= n; i++) { const t = i / n; if (!this.ok(this.pos.x + (x - this.pos.x) * t, this.pos.z + (z - this.pos.z) * t)) { clear = false; break; } }
    this.route = clear ? [[x, z]] : routePoint(this.pos.x, this.pos.z, x, z);
  }

  ok(x, z) {
    if (this.inDream) return Math.hypot(x - TAIXU.x, z - TAIXU.z) < TAIXU.r - 1.5;
    if (walkH(x, z) === null) return false;
    const R = 0.32;
    for (const c of COLLIDERS) {
      if (c.r !== undefined) { if (Math.hypot(x - c.x, z - c.z) < c.r + R) return false; continue; }
      const cs = Math.cos(c.rot), sn = Math.sin(c.rot);
      const dx = x - c.x, dz = z - c.z;
      const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      if (Math.abs(lx) < c.hw + R && Math.abs(lz) < c.hd + R) return false;
    }
    for (const [tx, tz, tr] of this.trees) if (Math.abs(x - tx) < 1.2 && Math.abs(z - tz) < 1.2 && Math.hypot(x - tx, z - tz) < tr * 0.5 + R) return false;
    return true;
  }

  update(dt, t) {
    const f = this.fig;
    let mx = 0, mz = 0;
    if (this.enabled) for (const k of this.held) { mx += KEYS[k][0]; mz += KEYS[k][1]; }
    const speed = this.run ? 5.2 : 2.8;
    let vx = 0, vz = 0;
    if (mx || mz) {
      const fw = this.rig.forward(), rt = this.rig.right();
      vx = fw.x * mz + rt.x * mx; vz = fw.z * mz + rt.z * mx;
      const L = Math.hypot(vx, vz) || 1; vx /= L; vz /= L;
    } else if (this.route.length && this.enabled) {
      const [tx, tz] = this.route[0], dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.3) this.route.shift(); else { vx = dx / d; vz = dz / d; }
    }
    if (vx || vz) {
      const step = speed * dt;
      const nx = this.pos.x + vx * step, nz = this.pos.z + vz * step;
      if (this.ok(nx, nz)) { this.pos.x = nx; this.pos.z = nz; }
      else if (this.ok(nx, this.pos.z)) this.pos.x = nx;
      else if (this.ok(this.pos.x, nz)) this.pos.z = nz;
      else this.route = [];
      f.faceTo(this.pos.x + vx, this.pos.z + vz);
      f.speed = speed;
    } else f.speed = 0;
    this.snapY();
    f.update(dt, t);
  }
}

export const _v = new THREE.Vector3();
