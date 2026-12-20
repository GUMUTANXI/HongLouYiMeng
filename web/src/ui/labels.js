import { esc } from '../escape.js';
// 世界空间标签：名牌、对话纸笺（逐字打出）、反思气泡、交互提示。
import * as THREE from 'three';

const root = () => document.getElementById('labels');
const v = new THREE.Vector3();

export class Labels {
  constructor(camera) {
    this.camera = camera;
    this.items = [];       // {el, obj, offset, kind, ttl}
  }
  nameTag(obj, text, color, sub) {
    const el = document.createElement('div');
    el.className = 'nametag';
    el.innerHTML = `<i style="background:${color}"></i><span>${esc(text)}</span>${sub ? `<em>${esc(sub)}</em>` : ''}`;
    root().appendChild(el);
    const it = { el, obj, offset: 2.35, kind: 'name' };
    this.items.push(it);
    return it;
  }
  /** 对话纸笺：text 逐字出现；返回 Promise（打完并停留后 resolve） */
  say(obj, text, { color = '#2a221c', hold = 1.4, speed = 16, emotion } = {}) {
    // 同一人只保留一条
    this.items.filter((i) => i.kind === 'say' && i.obj === obj).forEach((i) => this.remove(i));
    const el = document.createElement('div');
    el.className = 'say';
    el.style.setProperty('--c', color);
    const p = document.createElement('p'); el.appendChild(p);
    root().appendChild(el);
    const it = { el, obj, offset: 2.9, kind: 'say' };
    this.items.push(it);
    requestAnimationFrame(() => el.classList.add('in'));
    return new Promise((res) => {
      let i = 0;
      const chars = [...text];
      const step = () => {
        if (!it.el.isConnected) { res(); return; }
        p.textContent = chars.slice(0, ++i).join('');
        if (i < chars.length) setTimeout(step, 1000 / speed / (window.__simSpeed || 1));
        else setTimeout(() => { el.classList.add('out'); setTimeout(() => { this.remove(it); res(); }, 400); }, (hold + chars.length * 0.05) * 1000 / Math.min(window.__simSpeed || 1, 2));
      };
      step();
    });
  }
  thinking(obj) {
    const el = document.createElement('div');
    el.className = 'say thinking';
    el.innerHTML = '<p><b>·</b><b>·</b><b>·</b></p>';
    root().appendChild(el);
    const it = { el, obj, offset: 2.9, kind: 'think' };
    this.items.push(it);
    requestAnimationFrame(() => el.classList.add('in'));
    return () => this.remove(it);
  }
  thought(obj, text) {
    const el = document.createElement('div');
    el.className = 'thought';
    el.innerHTML = `<span class="seal">思</span><p>${esc(text)}</p>`;
    root().appendChild(el);
    const it = { el, obj, offset: 3.4, kind: 'thought', ttl: 7 };
    this.items.push(it);
    requestAnimationFrame(() => el.classList.add('in'));
  }
  prompt(obj, text) {
    if (this.promptIt?.obj === obj && this.promptIt.text === text) return;
    this.clearPrompt();
    if (!obj) return;
    const el = document.createElement('div');
    el.className = 'prompt';
    el.innerHTML = `<kbd>E</kbd>${esc(text)}`;
    root().appendChild(el);
    this.promptIt = { el, obj, offset: -0.2, kind: 'prompt', text };
    this.items.push(this.promptIt);
  }
  /** 好感变化：头顶浮起「♥ 好感 +1」，一边上升一边散开几颗小心 */
  affinity(obj, delta) {
    if (!delta) return;
    const up = delta > 0;
    const el = document.createElement('div');
    el.className = `aff-pop ${up ? 'up' : 'down'}`;
    el.innerHTML = `<div class="aff-in"><i>${up ? '♥' : '♡'}</i><b>好感 ${up ? '+' : '−'}${Math.abs(delta)}</b>${up ? '<s></s>'.repeat(6) : ''}</div>`;
    root().appendChild(el);
    this.items.push({ el, obj, offset: 2.75, kind: 'aff', ttl: 2.8, rise: 0.5 });
  }
  clearPrompt() { if (this.promptIt) { this.remove(this.promptIt); this.promptIt = null; } }
  remove(it) { it.el.remove(); this.items = this.items.filter((x) => x !== it); }

  update(dt) {
    const cam = this.camera, w = innerWidth, h = innerHeight;
    for (const it of [...this.items]) {
      if (it.rise) it.offset += it.rise * dt;
      if (it.ttl !== undefined) { it.ttl -= dt; if (it.ttl < 0.6) it.el.classList.add('out'); if (it.ttl < 0) { this.remove(it); continue; } }
      const o = it.obj;
      const vis = o.visible !== false && (!o.parent || o.parent.visible !== false);
      v.copy(o.position).add(new THREE.Vector3(0, it.offset * (o.scale?.x || 1), 0));
      const dist = cam.position.distanceTo(v);
      v.project(cam);
      const off = v.z > 1 || !vis || (it.kind === 'name' && dist > 75);
      if (off) { it.el.style.display = 'none'; continue; }
      it.el.style.display = '';
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      const s = Math.max(0.55, Math.min(1.15, 34 / dist));
      it.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${it.kind === 'name' ? s * 0.95 : Math.max(s, 0.8)})`;
      it.el.style.zIndex = String(1000 - Math.round(dist));
      if (it.kind === 'say') it.el.classList.toggle('far', dist > 60);
    }
  }
}
