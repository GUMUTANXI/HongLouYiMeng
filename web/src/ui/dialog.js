import { esc } from '../escape.js';
// 与 NPC 对话：卷轴面板 + 流式逐字 + 「此刻想起」检索面板。
import { chatStream } from '../api.js';
import { fillPortrait } from './portrait.js';
import { affWord } from '../sim/relations.js';
import { placeOf } from '../sim/nav.js';

const KIND = { seed: '原著', recent: '近日', obs: '园中见闻', chat: '与你交谈', heard: '听说', reflect: '感悟' };
const EMO_SEAL = { 喜: '喜', 怒: '嗔', 哀: '愁', 惊: '讶', 羞: '羞', 思: '思', 平: '和' };

export class Dialog {
  constructor({ onClose }) {
    this.onClose = onClose;
    const el = document.createElement('div');
    el.id = 'dialog';
    el.innerHTML = `
      <div class="dlg-portrait"></div>
      <div class="dlg-paper">
        <header><b class="dlg-name"></b><span class="dlg-title"></span><span class="dlg-aff"></span>
          <button class="dlg-mind-btn" title="查看此刻想起的往事（RAG 检索）">忆</button></header>
        <div class="dlg-log"></div>
        <form class="dlg-input"><input maxlength="120" placeholder="说点什么……　回车发送　Esc 告辞" /><button type="submit">言</button></form>
      </div>
      <aside class="dlg-mind"><h4>此刻想起</h4><div class="mind-body"></div></aside>`;
    document.getElementById('ui').appendChild(el);
    this.el = el;
    this.log = el.querySelector('.dlg-log');
    this.input = el.querySelector('input');
    this.mind = el.querySelector('.mind-body');
    el.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const t = this.input.value.trim(); if (t) { this.input.value = ''; this.send(t); } });
    el.querySelector('.dlg-mind-btn').addEventListener('click', () => el.classList.toggle('mind-open'));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.open) this.close(); });
    this.open = false;
    this.busy = false;
  }

  show(npc, ctx) {
    this.npc = npc; this.ctx = ctx; this.open = true;
    const c = npc.d;
    this.el.querySelector('.dlg-name').textContent = c.name;
    this.el.querySelector('.dlg-title').textContent = c.title;
    this.el.style.setProperty('--c', c.colors.robe);
    this.setAff(npc.affinity);
    fillPortrait(this.el.querySelector('.dlg-portrait'), c);
    this.log.innerHTML = '';
    this.mind.innerHTML = '<p class="mind-empty">等她开口，便知她想起了什么。</p>';
    this.el.classList.add('show');
    setTimeout(() => this.input.focus(), 400);
    const p = ctx.player;
    this.send(`（${p.name}走上前来见礼。）`, { hidden: true });
  }
  /** 好感表：中线为零，右红左青；delta 非零时跳一下并飞出「+1 ♥」 */
  setAff(v, delta = 0) {
    v = Number(v) || 0;
    const box = this.el.querySelector('.dlg-aff');
    if (!box.firstChild) box.innerHTML = '<em>好感</em><span class="aff-track"><i class="neg"></i><i class="pos"></i><b></b></span><span class="aff-val"></span><span class="aff-word"></span>';
    box.querySelector('.pos').style.width = `${Math.max(0, v) * 5}%`;
    box.querySelector('.neg').style.width = `${Math.max(0, -v) * 5}%`;
    box.querySelector('.aff-val').textContent = v > 0 ? `+${v}` : `${v}`;
    box.querySelector('.aff-word').textContent = affWord(v);
    box.classList.toggle('warm', v > 0); box.classList.toggle('cold', v < 0);
    if (!delta) return;
    box.classList.remove('bump-up', 'bump-down'); void box.offsetWidth;
    box.classList.add(delta > 0 ? 'bump-up' : 'bump-down');
    const fly = document.createElement('span');
    fly.className = `aff-fly ${delta > 0 ? 'up' : 'down'}`;
    fly.textContent = `${delta > 0 ? '♥ +' : '♡ −'}${Math.abs(delta)}`;
    box.appendChild(fly);
    setTimeout(() => fly.remove(), 1600);
  }

  line(who, text, cls = '') {
    const d = document.createElement('div');
    d.className = `ln ${who} ${cls}`;
    d.innerHTML = who === 'npc' ? '<span class="emo"></span><p></p>' : `<p>${esc(text)}</p>`;
    this.log.appendChild(d);
    this.log.scrollTop = this.log.scrollHeight;
    return d;
  }

  async send(text, { hidden = false } = {}) {
    if (this.busy) return;
    this.busy = true;
    const npc = this.npc, ctx = this.ctx;
    if (!hidden) this.line('me', text);
    const d = this.line('npc', '');
    const p = d.querySelector('p');
    d.classList.add('wait');
    let raw = '', shown = 0, emotion = null, done = false, mind = null, aff = null;
    // 逐字显示（与网络流速解耦，读起来更从容）
    const timer = setInterval(() => {
      const clean = raw.replace(/^\s*【[^】]{0,6}】?\s*/, '');
      if (shown < clean.length) { shown += clean.length - shown > 30 ? 3 : 1; p.textContent = clean.slice(0, shown); this.log.scrollTop = this.log.scrollHeight; npc.fig.talking = 0.25; }
      else if (done) { clearInterval(timer); }
    }, 38);
    try {
      // 告诉服务器她此刻实际所在（不是日程里要去的地方）
      const here = npc.dream ? '太虚幻境' : placeOf(npc.pos.x, npc.pos.z).place;
      await chatStream({ cid: npc.id, text, time: ctx.clock.time, location: here, activity: npc.activity }, (ev) => {
        if (ev.type === 'error') ctx.hud?.toast(esc(ev.message));
        if (ev.type === 'retrieval') { mind = ev; this.renderMind(ev.memories, ev.passages); }
        if (ev.type === 'delta') {
          d.classList.remove('wait'); raw += ev.text;
          const m = raw.match(/^\s*【([^|｜】])/);
          if (m && !emotion) { emotion = m[1]; this.stamp(d, emotion); npc.fig.setExpression(emotion, 6); }
        }
        if (ev.type === 'done') {
          emotion = ev.emotion; this.stamp(d, emotion); npc.fig.setExpression(emotion, 6); if (emotion !== '平') npc.fig.popIcon(emotion);
          if (ev.affinity !== undefined) { aff = ev; this.setAff(ev.affinity, ev.delta); ctx.onTurn?.(npc, ev); }
        }
      });
    } catch (e) {
      raw = `（${npc.short}似乎没有听清，只看了你一眼。）`;
      console.warn(e);
    }
    done = true;
    this.busy = false;
    ctx.onLine?.(npc, raw.replace(/^\s*【[^】]{0,6}】?\s*/, ''), { text, hidden, emotion, mind, affinity: aff?.affinity, delta: aff?.delta || 0 });
  }
  /** 回放：按录好的问答逐条重现 */
  async showScripted(npc, ctx, lines) {
    this.npc = npc; this.ctx = ctx; this.open = true;
    const c = npc.d;
    this.el.querySelector('.dlg-name').textContent = c.name;
    this.el.querySelector('.dlg-title').textContent = c.title;
    this.el.style.setProperty('--c', c.colors.robe);
    this.setAff(npc.affinity || 0);
    fillPortrait(this.el.querySelector('.dlg-portrait'), c);
    this.log.innerHTML = ''; this.mind.innerHTML = '';
    this.el.classList.add('show', 'scripted');
    document.getElementById('ui').classList.add('chatting');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const l of lines) {
      if (!this.open) break;
      if (!l.hidden && l.say) { this.line('me', l.say); await wait(700); }
      if (l.mind) this.renderMind(l.mind.memories, l.mind.passages);
      const d = this.line('npc', ''), p = d.querySelector('p');
      if (l.emotion) { this.stamp(d, l.emotion); npc.fig.setExpression(l.emotion, 5); }
      for (let i = 1; i <= l.text.length; i++) { p.textContent = l.text.slice(0, i); npc.fig.talking = 0.2; this.log.scrollTop = this.log.scrollHeight; await wait(42); }
      if (l.affinity !== undefined && l.affinity !== null) { this.setAff(l.affinity, l.delta || 0); ctx.onTurn?.(npc, l); }
      await wait(1400);
    }
    await wait(1200);
    this.el.classList.remove('show', 'scripted', 'mind-open');
    document.getElementById('ui').classList.remove('chatting');
    this.open = false;
  }
  stamp(d, e) { const s = d.querySelector('.emo'); s.textContent = EMO_SEAL[e] || '和'; s.classList.add('on'); }

  renderMind(mems, passages) {
    const bar = (k, v) => `<span class="bar"><i style="width:${Math.round(v * 100)}%"></i><em>${k}</em></span>`;
    this.mind.innerHTML = mems.map((m) => `
      <div class="mem">
        <div class="mem-tag">${KIND[m.kind] || ''}${m.chapter ? `·第${m.chapter}回` : ''}<b>${m.scores['总分'].toFixed(2)}</b></div>
        <p>${esc(m.text)}</p>
        <div class="bars">${bar('近', m.scores['近期'])}${bar('重', m.scores['重要'])}${bar('关', m.scores['相关'])}</div>
      </div>`).join('') +
      (passages.length ? `<h5>原著相关</h5>` + passages.map((p) => `<div class="psg"><div class="mem-tag">${esc(p.head)}</div><p>${esc(p.text.slice(0, 90))}……</p></div>`).join('') : '');
  }

  async close() {
    if (!this.open) return;
    this.open = false;
    this.el.classList.remove('show', 'mind-open');
    const npc = this.npc;
    this.onClose?.(npc);
  }
}
