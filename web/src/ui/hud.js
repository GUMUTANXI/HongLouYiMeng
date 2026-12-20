// 主界面：时辰盘、倍速、人物头像印、朱批事件流、印章按钮。
import { SHICHEN } from '../sim/clock.js';
import { fillPortrait, mountPortraitPicker } from './portrait.js';
import { affWord } from '../sim/relations.js';

const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

export class Hud {
  constructor({ characters, onSpeed, onPause, onFollow, actions }) {
    const ui = document.getElementById('ui');
    // 时辰盘
    const dial = document.createElement('div');
    dial.id = 'dial';
    const ring = SHICHEN.map((s, i) => {
      const a = (i / 12) * Math.PI * 2;
      return `<text x="${60 + Math.sin(a) * 43}" y="${60 - Math.cos(a) * 43 + 6}" text-anchor="middle">${s}</text>`;
    }).join('');
    dial.innerHTML = `
      <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="56" class="d-bg"/><circle cx="60" cy="60" r="33" class="d-in"/>
        <g class="d-ring">${ring}</g><path d="M60 3 l5 9 h-10z" class="d-mark"/>
        <circle cx="60" cy="60" r="14" class="d-sun"/></svg>
      <div class="d-day"></div><div class="d-era" title="书中此刻">第四十二回后<br>深秋</div>
      <div class="d-speed"><button data-s="0" title="暂停">止</button><button data-s="1" class="on">一</button><button data-s="2">二</button><button data-s="4">四</button></div>`;
    ui.appendChild(dial);
    this.dial = dial;
    mountPortraitPicker(dial);
    dial.querySelectorAll('.d-speed button').forEach((b) => b.addEventListener('click', () => {
      dial.querySelectorAll('.d-speed button').forEach((x) => x.classList.toggle('on', x === b));
      const s = Number(b.dataset.s);
      if (s === 0) onPause(true); else { onPause(false); onSpeed(s); }
    }));
    // 头像印
    const roster = document.createElement('div');
    roster.id = 'roster';
    roster.style.setProperty('--count', characters.length);
    this.rosterItems = {};
    for (const c of characters) {
      const it = document.createElement('button');
      it.className = 'r-item';
      it.style.setProperty('--c', c.colors.robe);
      it.innerHTML = `<div class="r-face"></div><span class="r-name">${c.short}<em class="r-aff"></em></span><div class="r-tip"><b>${c.name}</b><span class="r-where"></span><span class="r-plan"></span><span class="r-afftip"></span><span class="r-go">点一下　瞬移到${c.dream ? '太虚幻境' : '她身边'}</span></div><i class="r-know" title="已知道你"></i>`;
      fillPortrait(it.querySelector('.r-face'), c);
      it.addEventListener('click', () => onFollow(c.id));
      roster.appendChild(it);
      this.rosterItems[c.id] = it;
    }
    ui.appendChild(roster);
    // 朱批
    const feed = document.createElement('div');
    feed.id = 'feed';
    ui.appendChild(feed);
    this.feed = feed;
    // 印章按钮
    const seals = document.createElement('div');
    seals.id = 'seals';
    for (const [k, label, title] of actions) {
      const b = document.createElement('button');
      b.textContent = label; b.title = title; b.dataset.k = k;
      b.addEventListener('click', () => actions.find((a) => a[0] === k)[3]());
      seals.appendChild(b);
    }
    ui.appendChild(seals);
    this.seals = seals;
    // 底部提示
    const help = document.createElement('div');
    help.id = 'help';
    help.innerHTML = 'WASD 行走　Shift 快走　右键拖动 转视角　滚轮 远近　E 交谈　点左侧头像 瞬移到人物身边';
    ui.appendChild(help);
    setTimeout(() => help.classList.add('fade'), 12000);
  }

  setClock(clock) {
    const idx = SHICHEN.indexOf(clock.shichen);
    const frac = ((clock.minute + 60) % 120) / 120;
    this.dial.querySelector('.d-ring').style.transform = `rotate(${-(idx + frac - 0.5) * 30}deg)`;
    this.dial.querySelector('.d-day').textContent = `第${CN[clock.day] || clock.day + 1}日`;
    const sun = this.dial.querySelector('.d-sun');
    sun.classList.toggle('moon', clock.night);
  }
  setRoster(id, { where, plan, knows, affinity }) {
    const it = this.rosterItems[id];
    if (!it) return;
    if (affinity !== undefined) {
      const el = it.querySelector('.r-aff'), tip = it.querySelector('.r-afftip');
      if (affinity === null) { el.textContent = ''; tip.textContent = ''; }
      else {
        const v = Number(affinity) || 0;
        el.textContent = v > 0 ? `♥+${v}` : v < 0 ? `♡−${-v}` : '♡0';
        el.className = `r-aff ${v > 0 ? 'warm' : v < 0 ? 'cold' : ''}`;
        tip.textContent = `好感 ${v > 0 ? '+' : ''}${v}　${affWord(v)}`;
        if (it.affV !== undefined && it.affV !== v) { el.classList.add(v > it.affV ? 'pulse-up' : 'pulse-down'); setTimeout(() => el.classList.remove('pulse-up', 'pulse-down'), 1400); }
        it.affV = v;
      }
    }
    if (where !== undefined) it.querySelector('.r-where').textContent = where;
    if (plan !== undefined) it.querySelector('.r-plan').textContent = plan;
    if (knows !== undefined) it.classList.toggle('knows', knows);
  }
  /** 朱批：竖排红字事件 */
  note(text, { kind = 'event' } = {}) {
    const d = document.createElement('div');
    d.className = `note ${kind}`;
    d.textContent = text;
    this.feed.prepend(d);
    requestAnimationFrame(() => d.classList.add('in'));
    while (this.feed.children.length > 7) this.feed.lastChild.remove();
    setTimeout(() => d.classList.add('old'), 26000);
  }
  toast(html, secs = 4.5) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = html;
    document.getElementById('ui').appendChild(t);
    requestAnimationFrame(() => t.classList.add('in'));
    setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 600); }, secs * 1000);
  }
}
