import { esc } from '../escape.js';
// 弹出面板：大观园图、红线图、记忆簿、海棠诗社、每日回目。
import { api } from '../api.js';
import { BOUNDS, COMPOUNDS, EDGES, LAKE, NODES, STANDS, STREAMS } from '../world/layout.js';
import { portraitUrl, medalBox, placeholderSVG } from './portrait.js';
import { affWord, BONDS } from '../sim/relations.js';

function modal(id, title, sub) {
  const el = document.createElement('div');
  el.className = 'modal'; el.id = id;
  el.innerHTML = `<div class="m-card"><header><h2>${title}</h2>${sub ? `<span>${sub}</span>` : ''}<button class="m-x" title="收起">收</button></header><div class="m-body"></div></div>`;
  document.getElementById('ui').appendChild(el);
  el.querySelector('.m-x').addEventListener('click', () => el.classList.remove('show'));
  el.addEventListener('click', (e) => { if (e.target === el) el.classList.remove('show'); });
  return el;
}

// ---------------------------------------------------------------- 大观园图
export class MapScroll {
  constructor(game) {
    this.g = game;
    this.el = modal('map', '大观园图', '惜春奉命所绘，尚未完稿');
    this.el.classList.add('scroll');
    const body = this.el.querySelector('.m-body');
    body.innerHTML = '<canvas width="1280" height="980"></canvas><div class="map-pins"></div>';
    this.cv = body.querySelector('canvas');
    this.pins = body.querySelector('.map-pins');
    this.drawBase();
    this.cv.addEventListener('click', (e) => {
      const r = this.cv.getBoundingClientRect();
      const [x, z] = this.toWorld((e.clientX - r.left) / r.width * 1280, (e.clientY - r.top) / r.height * 980);
      let best = null, bd = 9;
      for (const [k, p] of Object.entries(STANDS)) { if (k in { 太虚幻境: 1, 薄命司: 1, 孽海情天: 1 }) continue; const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; best = k; } }
      if (best) { this.el.classList.remove('show'); this.g.walkPlayerTo(best); }
    });
  }
  toPx(x, z) { return [(x - BOUNDS.x0 + 6) / (BOUNDS.x1 - BOUNDS.x0 + 12) * 1280, (z - BOUNDS.z0 + 6) / (BOUNDS.z1 - BOUNDS.z0 + 12) * 980]; }
  toWorld(px, py) { return [px / 1280 * (BOUNDS.x1 - BOUNDS.x0 + 12) + BOUNDS.x0 - 6, py / 980 * (BOUNDS.z1 - BOUNDS.z0 + 12) + BOUNDS.z0 - 6]; }
  drawBase() {
    const c = this.cv.getContext('2d');
    c.fillStyle = '#ece0c4'; c.fillRect(0, 0, 1280, 980);
    // 纸纹
    for (let i = 0; i < 2400; i++) { c.fillStyle = `rgba(120,90,50,${Math.random() * 0.04})`; c.fillRect(Math.random() * 1280, Math.random() * 980, 2, 2); }
    // 水
    c.fillStyle = 'rgba(80,130,140,0.28)'; c.strokeStyle = 'rgba(40,70,80,0.5)'; c.lineWidth = 2;
    const [lx, lz] = this.toPx(LAKE.cx, LAKE.cz), sx = 1280 / (BOUNDS.x1 - BOUNDS.x0 + 12), sz = 980 / (BOUNDS.z1 - BOUNDS.z0 + 12);
    c.beginPath(); c.ellipse(lx, lz, LAKE.rx * sx, LAKE.rz * sz, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    for (const s of STREAMS) {
      c.lineWidth = s.w * 2 * sx; c.strokeStyle = 'rgba(80,130,140,0.32)'; c.lineCap = 'round';
      c.beginPath(); s.pts.forEach(([x, z], i) => { const [px, pz] = this.toPx(x, z); i ? c.lineTo(px, pz) : c.moveTo(px, pz); }); c.stroke();
    }
    // 路
    c.strokeStyle = 'rgba(60,45,30,0.45)'; c.lineWidth = 2; c.setLineDash([6, 5]);
    for (const [a, b] of EDGES) { const [x0, z0] = this.toPx(...NODES[a]), [x1, z1] = this.toPx(...NODES[b]); c.beginPath(); c.moveTo(x0, z0); c.lineTo(x1, z1); c.stroke(); }
    c.setLineDash([]);
    // 园墙
    c.strokeStyle = 'rgba(40,30,25,0.7)'; c.lineWidth = 4;
    const [a0, b0] = this.toPx(BOUNDS.x0, BOUNDS.z0), [a1, b1] = this.toPx(BOUNDS.x1, BOUNDS.z1);
    c.strokeRect(a0, b0, a1 - a0, b1 - b0);
    // 建筑
    for (const [name, cp] of Object.entries(COMPOUNDS)) {
      const [px, pz] = this.toPx(cp.x, cp.z);
      c.fillStyle = 'rgba(70,60,55,0.18)'; c.strokeStyle = 'rgba(40,30,25,0.75)'; c.lineWidth = 2;
      c.fillRect(px - cp.w / 2 * sx, pz - cp.d / 2 * sz, cp.w * sx, cp.d * sz); c.strokeRect(px - cp.w / 2 * sx, pz - cp.d / 2 * sz, cp.w * sx, cp.d * sz);
    }
    c.font = '30px MaShan, KaiTi, serif'; c.fillStyle = '#2a221c'; c.textAlign = 'center';
    for (const [name, p] of Object.entries(STANDS)) {
      if (['太虚幻境', '薄命司', '孽海情天'].includes(name)) continue;
      const [px, pz] = this.toPx(...p); c.fillText(name, px, pz - 18);
    }
    c.font = '22px WenKai, KaiTi, serif'; c.fillStyle = '#7a2a1e'; c.textAlign = 'left';
    c.fillText('点地名，便往那里去', 40, 950);
  }
  show() {
    this.el.classList.add('show');
    this.refresh();
    clearInterval(this.timer);
    this.timer = setInterval(() => { if (!this.el.classList.contains('show')) { clearInterval(this.timer); return; } this.refresh(); }, 500);
  }
  refresh() {
    const all = [...this.g.npcs.filter((n) => !n.dream && n.fig.root.visible), { id: 'player', short: this.g.player.name || '我', pos: this.g.me.pos, colors: { robe: '#a62a22' } }];
    this.pins.innerHTML = all.map((n) => {
      const [px, pz] = this.toPx(n.pos.x, n.pos.z);
      const color = n.d?.colors?.robe || n.colors.robe;
      return `<span class="pin ${n.id === 'player' ? 'me' : ''}" style="left:${px / 12.8}%;top:${pz / 9.8}%;--c:${color}">${esc(n.short)}</span>`;
    }).join('');
  }
}

// ---------------------------------------------------------------- 红线谱（缘）
// 中央是你；一圈是十三人（真立绘头像）。四层线：与你（金线，粗细随好感）、旧缘（原著关系）、
// 今日对谈（人物之间）、传话（朱红弧线，珠子沿线游走）。右侧：总览或所选人物的卡片。
const KIND_COLOR = { love: '#c2314a', kin: '#6a5240', friend: '#3d6b6a', poem: '#b8862a', dream: '#7a5aa0' };
const RING = ['baoyu', 'daiyu', 'baochai', 'xiangyun', 'miaoyu', 'xichun', 'tanchun', 'yingchun', 'liwan', 'xifeng', 'qiaojie', 'keqing', 'yuanchun'];


export class RedThread {
  constructor(game) {
    this.g = game;
    this.el = modal('thread', '红线谱', '园中人怎样认识你，消息又怎样一路传开');
    this.el.querySelector('header .m-x').insertAdjacentHTML('beforebegin', `<div class="t-layers">
      ${[['you', '与你'], ['bond', '旧缘'], ['talk', '今日对谈'], ['gossip', '传话']].map(([k, t]) => `<button data-l="${k}" class="on"><i class="l-${k}"></i>${t}</button>`).join('')}</div>`);
    this.el.querySelector('.t-layers').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      b.classList.toggle('on'); this.body.querySelector('.thread-svg')?.classList.toggle(`hide-${b.dataset.l}`, !b.classList.contains('on'));
    });
    this.body = this.el.querySelector('.m-body');
    this.sel = null;
  }

  async show() {
    this.el.classList.add('show');
    const g = this.g;
    if (!g.director.replay) g.rel.merge(await api.state().catch(() => null));
    this.sel = null;
    this.render();
  }

  render() {
    const g = this.g, rel = g.rel, chars = Object.fromEntries(g.world.characters.map((c) => [c.id, c]));
    const W = 920, H = 800, cx = 460, cy = 392, RX = 345, RY = 300, NR = 40;
    const pos = {};
    RING.forEach((id, i) => { const a = (i / RING.length) * Math.PI * 2 - Math.PI / 2; pos[id] = [cx + Math.cos(a) * RX, cy + Math.sin(a) * RY]; });
    const curve = (A, B, bend) => { const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, dx = B[0] - A[0], dy = B[1] - A[1]; return [mx - dy * bend, my + dx * bend]; };
    const ag = (id) => rel.agent(id);
    let L = { bond: '', talk: '', you: '', gossip: '' };
    // 旧缘：弧线略向圆心弯，中点一枚小签
    for (const [a, b, label, kind, note] of BONDS) {
      if (!pos[a] || !pos[b]) continue;
      const [qx, qy] = curve(pos[a], pos[b], -0.12), col = KIND_COLOR[kind];
      const mx = (pos[a][0] + 2 * qx + pos[b][0]) / 4, my = (pos[a][1] + 2 * qy + pos[b][1]) / 4;
      L.bond += `<g class="e bond" data-a="${a}" data-b="${b}"><path d="M${pos[a]} Q${qx} ${qy} ${pos[b]}" stroke="${col}" pathLength="1"/>
        <g class="tag" transform="translate(${mx} ${my})"><rect x="-17" y="-10" width="34" height="20" rx="10" fill="#f6ecd8" stroke="${col}"/><text y="5" fill="${col}">${label}</text></g><title>${chars[a]?.short}·${chars[b]?.short}：${note}</title></g>`;
    }
    // 今日对谈：两人之间的墨点线，数字为说过几回
    const pairs = {};
    for (const t of rel.talks) { const k = [t.a, t.b].sort().join('|'); (pairs[k] ??= []).push(t); }
    for (const [k, list] of Object.entries(pairs)) {
      const [a, b] = k.split('|'); if (!pos[a] || !pos[b]) continue;
      const [qx, qy] = curve(pos[a], pos[b], 0.1), mx = (pos[a][0] + 2 * qx + pos[b][0]) / 4, my = (pos[a][1] + 2 * qy + pos[b][1]) / 4;
      L.talk += `<g class="e talk" data-a="${a}" data-b="${b}"><path d="M${pos[a]} Q${qx} ${qy} ${pos[b]}"/>
        <g transform="translate(${mx} ${my})"><circle r="11"/><text y="4.5">${list.length > 1 ? list.length : '话'}</text></g>
        <title>${list.map((t) => `${t.time} ${chars[t.a]?.short}与${chars[t.b]?.short}在${t.where}「${t.topic}」`).join('\n')}</title></g>`;
    }
    // 与你：见过 = 金线（随好感变粗变红），听说 = 金色虚线
    for (const id of RING) {
      const s = ag(id); if (!s.knows || !pos[id]) continue;
      const w = s.met ? 2.2 + Math.max(0, s.affinity) * 0.45 : 1.6;
      const col = s.affinity > 2 ? '#c2314a' : s.affinity < 0 ? '#6f8494' : '#c9a24a';
      L.you += `<g class="e you ${s.met ? 'met' : 'heard'}" data-a="${id}" data-b="me"><path d="M${cx} ${cy} L${pos[id]}" stroke="${col}" stroke-width="${w}"/></g>`;
    }
    // 传话：朱红弧线 + 箭头 + 游走的珠子
    rel.gossip.forEach((e, i) => {
      if (!pos[e.from] || !pos[e.to]) return;
      const [qx, qy] = curve(pos[e.from], pos[e.to], 0.28), d = `M${pos[e.from]} Q${qx} ${qy} ${pos[e.to]}`;
      L.gossip += `<g class="e gossip" data-a="${e.from}" data-b="${e.to}"><path id="gp${i}" d="${d}" marker-end="url(#t-arrow)"/>
        <circle r="5" class="bead"><animateMotion dur="2.6s" begin="${(i * 0.4).toFixed(1)}s" repeatCount="indefinite" keyPoints="0;1" keyTimes="0;1" calcMode="linear"><mpath href="#gp${i}"/></animateMotion></circle>
        <title>${esc(e.time)} ${chars[e.from]?.short}对${chars[e.to]?.short}说：${esc(e.text)}</title></g>`;
    });
    // 人物节点：圆章（衣色底晕 + 半身立绘 + 金边 + 联珠纹）+ 名签 + 状态 + 好感心
    const defs = [], nodes = [];
    RING.forEach((id, i) => {
      const c = chars[id]; if (!c) return;
      const [x, y] = pos[id], s = ag(id), m = medalBox(id, x, y, NR);
      defs.push(`<clipPath id="tc-${id}"><circle cx="${x}" cy="${y}" r="${NR}"/></clipPath>
        <radialGradient id="tg-${id}" cx="50%" cy="38%" r="62%"><stop offset="0" stop-color="#fbf4e4"/><stop offset=".55" stop-color="${c.colors.robe}" stop-opacity=".28"/><stop offset="1" stop-color="${c.colors.robe}" stop-opacity=".55"/></radialGradient>`);
      const chip = s.met ? `见过 ×${s.met}` : s.knows ? `听${s.heardFrom || '人'}说起` : c.dream ? '梦中人' : '未识';
      const k = (NR + 3) * 0.72;
      const heart = s.knows ? `<g class="heart ${s.affinity > 0 ? 'warm' : s.affinity < 0 ? 'cold' : ''}" transform="translate(${x + k} ${y - k})"><circle r="13"/><text y="4.5">${s.affinity > 0 ? '+' : ''}${s.affinity}</text></g>` : '';
      nodes.push(`<g class="n ${s.knows ? 'knows' : ''} ${s.met ? 'met' : ''} ${c.dream ? 'dream' : ''}" data-id="${id}" style="--c:${c.colors.robe};--i:${i}">
        <circle cx="${x}" cy="${y}" r="${NR + 14}" class="aura"/>
        <circle cx="${x}" cy="${y}" r="${NR + 9}" class="beads"/>
        <circle cx="${x}" cy="${y}" r="${NR + 4}" class="outer"/>
        <circle cx="${x}" cy="${y}" r="${NR}" fill="url(#tg-${id})"/>
        <image href="${portraitUrl(id)}" x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}" clip-path="url(#tc-${id})" preserveAspectRatio="none"/>
        <circle cx="${x}" cy="${y}" r="${NR}" class="rim"/>
        <g class="plate" transform="translate(${x} ${y + NR + 22})"><rect x="${-(c.short.length * 11 + 16)}" y="-13" width="${c.short.length * 22 + 32}" height="26" rx="13"/><text y="7">${c.short}</text></g>
        <text x="${x}" y="${y + NR + 52}" class="chip ${s.met ? 'met' : s.knows ? 'heard' : ''}">${chip}</text>${heart}</g>`);
    });
    const pid = g.player.gender === 'm' ? 'player_m' : 'player_f', pm = medalBox(pid, cx, cy, 52);
    const me = `<g class="me"><circle cx="${cx}" cy="${cy}" r="70" class="me-ring"/><circle cx="${cx}" cy="${cy}" r="70" class="me-ring r2"/>
      <clipPath id="tc-me"><rect x="${cx - 52}" y="${cy - 52}" width="104" height="104" rx="18"/></clipPath>
      <rect x="${cx - 57}" y="${cy - 57}" width="114" height="114" rx="22" class="me-outer"/>
      <rect x="${cx - 52}" y="${cy - 52}" width="104" height="104" rx="18" class="me-box"/>
      <image href="${portraitUrl(pid)}" x="${pm.x}" y="${pm.y}" width="${pm.w}" height="${pm.h}" clip-path="url(#tc-me)" preserveAspectRatio="none"/>
      <rect x="${cx - 52}" y="${cy - 52}" width="104" height="104" rx="18" class="me-rim"/>
      <g class="plate me-plate" transform="translate(${cx} ${cy + 76})"><rect x="${-(g.player.name.length * 13 + 18)}" y="-15" width="${g.player.name.length * 26 + 36}" height="30" rx="15"/><text y="8">${esc(g.player.name)}</text></g></g>`;
    this.body.innerHTML = `<div class="t-wrap">
      <svg viewBox="0 0 ${W} ${H}" class="thread-svg">
        <defs>${defs.join('')}<marker id="t-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 L3,5 Z" fill="#b0281e"/></marker>
          <radialGradient id="t-wash"><stop offset="0" stop-color="#f7eedb"/><stop offset=".7" stop-color="#efe2c6" stop-opacity=".6"/><stop offset="1" stop-color="#efe2c6" stop-opacity="0"/></radialGradient></defs>
        <ellipse cx="${cx}" cy="${cy}" rx="${RX + 70}" ry="${RY + 70}" fill="url(#t-wash)"/>
        <ellipse cx="${cx}" cy="${cy}" rx="${RX}" ry="${RY}" class="orbit"/><ellipse cx="${cx}" cy="${cy}" rx="${RX * 0.5}" ry="${RY * 0.5}" class="orbit inner"/>
        <text x="${cx}" y="${cy + 26}" class="wm">缘</text>
        <g class="L-bond">${L.bond}</g><g class="L-talk">${L.talk}</g><g class="L-you">${L.you}</g><g class="L-gossip">${L.gossip}</g>
        ${me}<g class="nodes">${nodes.join('')}</g>
      </svg>
      <aside class="t-side"></aside></div>`;
    const svg = this.body.querySelector('.thread-svg');
    for (const b of this.el.querySelectorAll('.t-layers button')) svg.classList.toggle(`hide-${b.dataset.l}`, !b.classList.contains('on'));
    const focus = (id) => {
      svg.classList.toggle('focus', !!id);
      svg.querySelectorAll('.e').forEach((e) => e.classList.toggle('lit', !!id && (e.dataset.a === id || e.dataset.b === id)));
      svg.querySelectorAll('.n').forEach((n) => n.classList.toggle('lit', n.dataset.id === id));
    };
    svg.querySelectorAll('.n').forEach((n) => {
      n.addEventListener('mouseenter', () => focus(n.dataset.id));
      n.addEventListener('mouseleave', () => focus(this.sel));
      n.addEventListener('click', (e) => { e.stopPropagation(); this.sel = n.dataset.id; focus(this.sel); this.side(); });
    });
    svg.addEventListener('click', () => { this.sel = null; focus(null); this.side(); });
    this.side();
  }

  side() {
    const g = this.g, rel = g.rel, box = this.body.querySelector('.t-side'), c = this.sel && g.world.characters.find((x) => x.id === this.sel);
    const nm = (id) => g.byId[id]?.short || '';
    if (!c) {
      const knows = RING.filter((id) => rel.agent(id).knows), met = knows.filter((id) => rel.agent(id).met);
      const rank = [...knows].sort((a, b) => rel.agent(b).affinity - rel.agent(a).affinity);
      box.innerHTML = `<div class="ts-stats">
          <div><b>${knows.length}<small>/13</small></b><span>认识你</span></div><div><b>${met.length}</b><span>见过面</span></div>
          <div><b>${knows.length - met.length}</b><span>只听说</span></div><div><b>${rel.gossip.length}</b><span>回传话</span></div></div>
        <h4>好感</h4>${rank.length ? `<ul class="ts-rank">${rank.map((id) => { const v = rel.agent(id).affinity; return `<li data-id="${id}"><span>${nm(id)}</span><i class="bar"><i class="${v >= 0 ? 'pos' : 'neg'}" style="width:${Math.abs(v) * 10}%"></i></i><em class="${v > 0 ? 'warm' : v < 0 ? 'cold' : ''}">${v > 0 ? '+' : ''}${v}　${affWord(v)}</em></li>`; }).join('')}</ul>` : '<p class="ts-empty">还没有人认识你。去园里走走，找人说说话。</p>'}
        <h4>传话</h4>${rel.gossip.length ? `<ol class="ts-gossip">${[...rel.gossip].reverse().map((e) => `<li><b>${nm(e.from)}</b><i>→</i><b>${nm(e.to)}</b><em>${esc(e.time)}</em><p>${esc(e.text)}</p></li>`).join('')}</ol>` : '<p class="ts-empty">还没有人在背后说起你。</p>'}
        <h4>今日园中对谈</h4>${rel.talks.length ? `<ul class="ts-talks">${[...rel.talks].reverse().slice(0, 12).map((t) => `<li><b>${nm(t.a)}·${nm(t.b)}</b><span>${esc(t.where)}「${esc(t.topic)}」</span><em>${esc(t.time)}</em></li>`).join('')}</ul>` : '<p class="ts-empty">园中还没有人说过话。</p>'}`;
      box.querySelectorAll('.ts-rank li').forEach((li) => li.addEventListener('click', () => this.body.querySelector(`.n[data-id="${li.dataset.id}"]`)?.dispatchEvent(new MouseEvent('click'))));
      return;
    }
    const s = rel.agent(c.id);
    const how = s.met ? `亲自说过 ${s.met} 回话` : s.knows ? `没见过你，听${s.heardFrom || '人'}说起过` : c.dream ? '在太虚幻境，入梦方能相见' : '还不认识你';
    const bonds = BONDS.filter(([a, b]) => a === c.id || b === c.id).map(([a, b, label, kind, note]) => `<span class="bd" style="--k:${KIND_COLOR[kind]}" title="${note}">${nm(a === c.id ? b : a)}<i>${label}</i></span>`).join('');
    const talks = rel.talks.filter((t) => t.a === c.id || t.b === c.id).map((t) => `<li>${esc(t.time)} 与<b>${nm(t.a === c.id ? t.b : t.a)}</b>在${esc(t.where)}「${esc(t.topic)}」${(t.a === c.id ? t.dab : t.dba) ? `<em class="${(t.a === c.id ? t.dab : t.dba) > 0 ? 'warm' : 'cold'}">${(t.a === c.id ? t.dab : t.dba) > 0 ? '更亲近了' : '有些不快'}</em>` : ''}</li>`).join('');
    const gos = rel.gossip.filter((e) => e.from === c.id || e.to === c.id).map((e) => `<li>${e.from === c.id ? `对<b>${nm(e.to)}</b>说起你` : `听<b>${nm(e.from)}</b>说起你`}：${esc(e.text)}</li>`).join('');
    const v = s.affinity;
    box.innerHTML = `<div class="tc-head" style="--c:${c.colors.robe}">
        <div class="tc-face" style="${(() => { const m = medalBox(c.id, 50, 50, 50); return `background-image:url(${portraitUrl(c.id)});background-size:${m.w}% ${m.h}%;background-position:${(m.x / (100 - m.w)) * 100}% ${(m.y / (100 - m.h)) * 100}%`; })()}"></div>
        <div><h3>${c.name}</h3><span class="tc-title">${c.title}</span><span class="tc-home">${c.dream ? '太虚幻境' : c.home}</span></div>
        <button class="tc-back" title="返回总览">总览</button></div>
      <div class="tc-aff ${v > 0 ? 'warm' : v < 0 ? 'cold' : ''}"><em>好感</em><span class="aff-track"><i class="neg" style="width:${Math.max(0, -v) * 5}%"></i><i class="pos" style="width:${Math.max(0, v) * 5}%"></i><b></b></span><strong>${v > 0 ? '+' : ''}${v}</strong><span>${s.knows ? affWord(v) : '—'}</span></div>
      <dl class="tc-rows"><dt>相识</dt><dd>${how}</dd>
        ${s.impression ? `<dt>印象</dt><dd>${esc(s.impression)}</dd>` : ''}
        ${s.memory ? `<dt>记得</dt><dd>${esc(s.memory)}</dd>` : ''}
        ${s.appointment ? `<dt>约定</dt><dd class="red">${s.appointment.shichen}时　${esc(s.appointment.location)}</dd>` : ''}
        ${g.byId[c.id]?.plan ? `<dt>今日</dt><dd>${esc(g.byId[c.id].plan)}</dd>` : ''}</dl>
      <h4>旧缘</h4><div class="tc-bonds">${bonds || '<span class="ts-empty">—</span>'}</div>
      ${talks ? `<h4>今日与人说话</h4><ul class="tc-list">${talks}</ul>` : ''}
      ${gos ? `<h4>关于你的话</h4><ul class="tc-list red">${gos}</ul>` : ''}`;
    box.querySelector('.tc-back').addEventListener('click', () => { this.sel = null; this.body.querySelector('.thread-svg').dispatchEvent(new MouseEvent('click')); });
  }
}

// ---------------------------------------------------------------- 记忆簿
const KIND = { seed: '原著', recent: '近日', obs: '见闻', chat: '与你', heard: '听说', reflect: '感悟' };
export class MemoryBook {
  constructor(game) {
    this.g = game;
    this.el = modal('memory', '记忆簿', '每个人的记忆流：原著往事、园中见闻、听来的消息、自己的感悟');
    const body = this.el.querySelector('.m-body');
    body.innerHTML = '<nav class="mb-nav"></nav><div class="mb-list"></div>';
    this.nav = body.querySelector('.mb-nav'); this.list = body.querySelector('.mb-list');
    for (const c of game.world.characters) {
      const b = document.createElement('button'); b.textContent = c.short; b.style.setProperty('--c', c.colors.robe);
      b.addEventListener('click', () => this.load(c.id)); this.nav.appendChild(b);
    }
  }
  show(cid) { this.el.classList.add('show'); this.load(cid || this.cur || 'daiyu'); }
  async load(cid) {
    this.cur = cid;
    this.nav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.textContent === this.g.byId[cid].short));
    const mems = await api.memories(cid).catch(() => []);
    const live = mems.filter((m) => !['seed', 'recent'].includes(m.kind)), seed = mems.filter((m) => ['seed', 'recent'].includes(m.kind));
    const row = (m) => `<li class="k-${m.kind}"><span class="mk">${KIND[m.kind] || ''}${m.chapter ? `<br>第${m.chapter}回` : ''}</span><p>${esc(m.text)}</p><i>${'●'.repeat(Math.max(1, Math.round(m.importance / 2)))}</i></li>`;
    this.list.innerHTML = `<h4>园中新添（${live.length}）</h4><ul>${live.map(row).join('') || '<li class="empty">还没有新的记忆。</li>'}</ul>
      <h4>原著往事（${seed.length}，截至第${this.g.byId[cid].d.dream && cid === 'keqing' ? 13 : 42}回）</h4><ul>${seed.slice(0, 80).map(row).join('')}</ul>`;
  }
}

// ---------------------------------------------------------------- 海棠诗社
export class Poetry {
  constructor(game) {
    this.g = game;
    this.el = modal('poetry', '海棠诗社', '秋爽斋 · 社长李纨');
    this.body = this.el.querySelector('.m-body');
  }
  async show(ids) {
    this.el.classList.add('show');
    this.body.innerHTML = '<div class="po-wait">社长正在拟题……</div>';
    const g = this.g;
    let st;
    try { st = await api.poetryStart({ ids, time: g.clock.time }); } catch { this.body.innerHTML = '<div class="po-wait">今日诗社散了，改日再来。</div>'; return; }
    this.title = st.title;
    this.body.innerHTML = `
      <div class="po-head"><div class="po-title">咏${esc(st.title.replace(/^咏/, ''))}</div><div class="po-rhyme">限${esc(st.rhyme)}　${esc((st.rhyme_words || []).join(' '))}</div>
      <p class="po-ann">李纨道：${esc(st.announce)}</p></div>
      <div class="po-cards"></div>
      <div class="po-mine"><textarea rows="4" maxlength="60" placeholder="你也作一首七言绝句，每句七字，四句用换行隔开。不作也无妨。"></textarea>
        <button class="po-go">请社长评阅</button></div>
      <div class="po-judge"></div>`;
    const cards = this.body.querySelector('.po-cards');
    g.hud.note(`秋爽斋诗社起社，题为《${st.title}》`, { kind: 'big' });
    const poems = await api.poetryCompose({ ids, title: st.title, rhyme: st.rhyme }).catch(() => []);
    this.poems = [];
    for (const p of poems) {
      const c = g.byId[p.cid]; if (!c) continue;
      this.poems.push({ author: c.name, poem: p.poem });
      const d = document.createElement('div');
      d.className = 'po-card';
      d.innerHTML = `<div class="po-text">${p.poem.split(/\n|[，。；]/).filter(Boolean).map((l) => `<span>${esc(l.trim())}</span>`).join('')}</div><div class="po-author" style="--c:${c.d.colors.robe}">${c.d.title}</div><p class="po-note">${esc(p.note || '')}</p>`;
      cards.appendChild(d);
      requestAnimationFrame(() => d.classList.add('in'));
      await new Promise((r) => setTimeout(r, 650));
    }
    this.body.querySelector('.po-go').addEventListener('click', () => this.judge());
  }
  async judge() {
    const mine = this.body.querySelector('textarea').value.trim();
    const poems = [...this.poems];
    if (mine) poems.push({ author: this.g.player.name, poem: mine });
    const box = this.body.querySelector('.po-judge');
    box.innerHTML = '<div class="po-wait">社长细细看了一回……</div>';
    const res = await api.poetryJudge({ title: this.title, poems }).catch(() => null);
    if (!res) { box.innerHTML = '<div class="po-wait">社长说：今日且不评了。</div>'; return; }
    box.innerHTML = `<ol>${(res.ranking || []).map((r, i) => `<li>${i === 0 ? '<b class="kui">魁</b>' : ''}<em>${esc(r.author)}</em>${esc(r.comment)}</li>`).join('')}</ol><p class="po-sum">李纨道：${esc(res.summary || '')}</p>`;
    const first = res.ranking?.[0]?.author;
    if (first) this.g.hud.note(`诗社评定，${first}夺魁`, { kind: 'big' });
  }
}

// ---------------------------------------------------------------- 回目
export function showHuimu({ chapter, up, down }) {
  const cn = (n) => { const d = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九']; return n < 10 ? d[n] : n < 20 ? '十' + (n % 10 ? d[n % 10] : '') : d[Math.floor(n / 10)] + '十' + (n % 10 ? d[n % 10] : ''); };
  const el = document.createElement('div');
  el.className = 'huimu';
  el.innerHTML = `<div class="hm-num">第${cn(chapter)}回</div><div class="hm-lines"><span>${esc(up)}</span><span>${esc(down)}</span></div><div class="hm-seal">红楼一梦</div>`;
  document.getElementById('ui').appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  const close = () => { el.classList.remove('in'); setTimeout(() => el.remove(), 900); };
  el.addEventListener('click', close);
  setTimeout(close, 7500);
}

export { placeholderSVG };
