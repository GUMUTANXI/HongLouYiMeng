// NPC：按时辰日程沿路网移动；到地方后闲逛并做动作；可被约定/结伴覆盖日程。
import * as THREE from 'three';
import { STANDS, TAIXU } from '../world/layout.js';
import { groundH, walkH } from '../world/terrain.js';
import { COLLIDERS } from '../world/buildings.js';

export function inBuilding(x, z) {
  for (const c of COLLIDERS) {
    if (c.r !== undefined) { if (Math.hypot(x - c.x, z - c.z) < c.r + 0.3) return true; continue; }
    const cs = Math.cos(c.rot), sn = Math.sin(c.rot), dx = x - c.x, dz = z - c.z;
    if (Math.abs(dx * cs - dz * sn) < c.hw + 0.3 && Math.abs(dx * sn + dz * cs) < c.hd + 0.3) return true;
  }
  return false;
}
import { DAY_ORDER } from './clock.js';
import { routeTo } from './nav.js';

const WALK = 1.5;   // 米/秒

// 动作 → 道具/图标
const ACT_FX = [
  [/葬|扫/, { prop: '花锄', icon: '哀' }], [/画/, { prop: '画笔', icon: '画' }], [/茶|烹/, { icon: '茶' }],
  [/诗/, { icon: '诗' }], [/睡|歇/, { icon: '眠' }], [/书|帖|字/, { icon: '思' }],
];

export class NPC {
  constructor(data, figure, scene) {
    this.d = data;
    this.id = data.id; this.name = data.name; this.short = data.short;
    this.dream = !!data.dream;
    this.fig = figure;
    figure.attach(scene);
    this.pos = figure.root.position;
    this.place = null; this.activity = '';
    this.route = [];
    this.state = 'idle';           // idle | walk | talk | chat | sleep
    this.partner = null;
    this.override = null;          // {place, activity, day, sc}
    this.wanderT = 2 + Math.random() * 6;
    this.cool = new Map();          // partnerId -> 游戏分钟
    this.lastFx = 0;
    this.plan = '';
    this.knowsPlayer = false;
    this.affinity = 0;
    this.thought = '';
    this.hold = 0;                 // >0 时停步等人（玩家瞬移过来时）
    // 出生在日程第一个地点附近
    const p0 = this.placeFor({ shichen: '辰', scIndex: 1, night: false, day: 0 });
    this.place = p0.place; this.activity = p0.activity;
    const s = this.stand(p0.place);
    this.pos.set(s[0] + (Math.random() - 0.5) * 3, 0, s[1] + (Math.random() - 0.5) * 3);
    this.snapY();
  }

  /** 地点坐标：太虚幻境的地点在浮岛上 */
  stand(place) {
    const s = STANDS[place] || STANDS[this.d.home];
    if (this.dream) return [TAIXU.x + s[0], TAIXU.z + s[1]];
    return s;
  }
  snapY() {
    if (this.dream) { this.pos.y = TAIXU.y + 0.6; return; }
    const h = walkH(this.pos.x, this.pos.z);
    this.pos.y = h ?? Math.max(groundH(this.pos.x, this.pos.z), 0.3);
  }

  placeFor(clock) {
    if (this.override && this.override.day === clock.day && this.override.sc === clock.shichen) return this.override;
    if (clock.night || clock.scIndex < 0) return { place: this.d.home, activity: '歇息' };
    const [place, activity] = this.d.schedule[Math.max(0, Math.min(7, clock.scIndex))];
    return { place, activity };
  }

  goTo(place, activity) {
    this.place = place; this.activity = activity || this.activity;
    if (this.dream) {
      const s = this.stand(place);
      this.route = [[s[0] + (Math.random() - 0.5) * 3, s[1] + (Math.random() - 0.5) * 3]];
    } else {
      this.route = routeTo(this.pos.x, this.pos.z, place);
    }
    if (this.route.length) this.state = 'walk';
  }
  free() { return this.state === 'idle' || this.state === 'walk'; }

  applyActivityFx() {
    let prop = null, icon = null;
    for (const [re, fx] of ACT_FX) if (re.test(this.activity)) { prop = fx.prop || null; icon = fx.icon || null; break; }
    if (this.id === 'miaoyu') prop = '拂尘';
    if (this.id !== 'qiaojie') this.fig.setProp(prop);
    return icon;
  }

  update(dt, t, clock, speedMul = 1) {
    const f = this.fig;
    // 有人瞬移到身边：停下脚步等一会儿，路线保留，等完再接着走
    if (this.hold > 0 && (this.state === 'walk' || this.state === 'idle')) {
      this.hold -= dt; f.speed = 0; f.update(dt, t); return;
    }
    // 日程
    if (this.state === 'idle' || this.state === 'walk' || this.state === 'sleep') {
      const want = this.placeFor(clock);
      if (want.place !== this.place) {
        if (this.state === 'sleep') { f.root.visible = true; this.state = 'idle'; }
        this.goTo(want.place, want.activity);
      } else if (want.activity !== this.activity) {
        this.activity = want.activity;
      }
    }
    // 移动
    if (this.state === 'walk' && this.route.length) {
      const [tx, tz] = this.route[0];
      const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
      const step = WALK * speedMul * dt;
      if (d <= step + 0.05) {
        this.pos.x = tx; this.pos.z = tz; this.route.shift();
        if (!this.route.length) { this.state = 'idle'; this.wanderT = 3 + Math.random() * 6; const ic = this.applyActivityFx(); if (ic && Math.random() < 0.6) f.popIcon(ic); }
      } else {
        this.pos.x += dx / d * step; this.pos.z += dz / d * step;
        f.faceTo(tx, tz);
      }
      f.speed = WALK * Math.min(speedMul, 2.2);
      this.snapY();
    } else {
      f.speed = 0;
    }
    // 闲逛 / 动作
    if (this.state === 'idle') {
      this.wanderT -= dt * speedMul;
      if (this.wanderT < 0) {
        this.wanderT = 6 + Math.random() * 10;
        const s = this.stand(this.place);
        if (Math.random() < 0.5) {
          const a = Math.random() * Math.PI * 2, r = 0.5 + Math.random() * 2.2;
          const nx = s[0] + Math.cos(a) * r, nz = s[1] + Math.sin(a) * r;
          if (this.dream || (walkH(nx, nz) !== null && !inBuilding(nx, nz))) { this.route = [[nx, nz]]; this.state = 'walk'; }
        } else {
          if (/画|字|帖|书|针线|茶|葬|扫/.test(this.activity)) f.gesture();
          f.yawGoal += (Math.random() - 0.5) * 1.6;
        }
      }
      // 夜里回房
      if (clock.night && this.place === this.d.home && !this.dream) {
        const s = this.stand(this.place);
        if (Math.hypot(s[0] - this.pos.x, s[1] - this.pos.z) < 3) { this.state = 'sleep'; f.root.visible = false; }
      }
    }
    if (this.state === 'sleep') {
      f.root.visible = false;
      for (const r of f.ribbons) r.mesh.visible = false;
    } else for (const r of f.ribbons) r.mesh.visible = f.root.visible;
    f.update(dt, t);
  }

  canTalkWith(o, now) {
    const last = this.cool.get(o.id) ?? -1e9;
    return now - last > 200;
  }
}

export const tmpV = new THREE.Vector3();
export { DAY_ORDER };
