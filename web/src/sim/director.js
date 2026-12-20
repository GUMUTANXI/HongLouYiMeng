// 导演：NPC 相遇对谈、玩家交互、主动招呼、反思与状态轮询、每日打算与回目、录制。
import { api, REC } from '../api.js';
import { STANDS } from '../world/layout.js';
import { placeOf } from './nav.js';

const TALK_DIST = 3.2;

export class Director {
  constructor(game) {
    this.g = game;
    this.active = 0;
    this.encT = 0; this.pollT = 0; this.stateT = 0;
    this.evSeq = 0;
    this.greeted = new Map();
    this.near = null;
    this.replay = null;       // 回放模式时为 Replay 实例
    game.clock.on('shichen', (sc) => this.onShichen(sc));
  }

  // ------------------------------------------------------------ 每帧
  update(dt) {
    const g = this.g;
    if (!g.started) return;
    this.encT -= dt; this.pollT -= dt; this.stateT -= dt;
    if (this.encT < 0) { this.encT = 0.6; if (!this.replay) this.checkEncounters(); this.checkGreet(); }
    if (this.pollT < 0) { this.pollT = 3; if (!this.replay) this.pollEvents(); }
    if (this.stateT < 0) { this.stateT = 4; if (!this.replay) this.pollState(); }
    this.checkNear();
  }

  // ------------------------------------------------------------ NPC 相遇
  checkEncounters() {
    const g = this.g;
    if (this.active >= 2 || g.clock.night || g.clock.paused) return;
    const list = g.npcs.filter((n) => n.free() && n.fig.root.visible && n !== g.dialogNpc);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.dream !== b.dream || a.id === 'qiaojie' && b.id === 'qiaojie') continue;
      const d = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
      if (d > TALK_DIST || !a.canTalkWith(b, g.clock.now)) continue;
      const bothIdle = a.state === 'idle' && b.state === 'idle';
      if (Math.random() > (bothIdle ? 0.55 : 0.22)) continue;
      this.talk(a, b);
      return;
    }
  }

  async talk(a, b, preset = null) {
    const g = this.g;
    this.active++;
    for (const [x, y] of [[a, b], [b, a]]) { x.state = 'talk'; x.partner = y; x.route = []; x.fig.faceTo(y.pos.x, y.pos.z); x.fig.speed = 0; }
    a.fig.greet(); setTimeout(() => b.fig.greet(), 350);
    const loc = placeOf(a.pos.x, a.pos.z).place;
    const where = a.dream ? '太虚幻境' : loc;
    const stopThink = g.labels.thinking(a.fig.root);
    let res = preset;
    const t0 = { ...g.clock.time };
    if (!res) {
      try {
        res = await api.converse({ a: a.id, b: b.id, time: g.clock.time, location: where, act_a: a.activity, act_b: b.activity });
      } catch (e) {
        console.warn(e);
        res = { topic: '寒暄', lines: [{ who: 'A', text: `${a.d.short}也在这里？`, emotion: '喜' }, { who: 'B', text: '出来走走，看看这秋景。', emotion: '平' }], spread: [] };
      }
    }
    stopThink();
    if (REC.on && !preset) REC.events.push({ type: 'converse', t: t0, a: a.id, b: b.id, where, res: { topic: res.topic, lines: res.lines, spread: res.spread, next: res.next, affinity_ab: res.affinity_ab || 0, affinity_ba: res.affinity_ba || 0 } });
    g.hud.note(`${a.short}与${b.short}在${where}闲话「${res.topic || '家常'}」`);
    g.audio?.chime(0.25);
    for (const ln of res.lines || []) {
      const sp = ln.who === 'A' ? a : b;
      sp.fig.setExpression(ln.emotion || '平', 4);
      if (ln.emotion && ln.emotion !== '平') sp.fig.popIcon(ln.emotion);
      if (Math.random() < 0.45) sp.fig.gesture();
      sp.fig.talking = 3;
      await g.labels.say(sp.fig.root, ln.text, { color: sp.d.colors.robe });
      sp.fig.talking = 0;
    }
    g.rel?.onTalk(a.id, b.id, res, where, t0);
    for (const e of res.spread || []) {
      const from = g.byId[e.from], to = g.byId[e.to];
      if (!from || !to) continue;
      g.hud.note(`${from.short}向${to.short}说起了${g.player.name}`, { kind: 'gossip' });
      g.hud.toast(`<b class="red">消息传开</b>${from.short}把你的事说给了${to.short}听`);
    }
    if (res.next?.together && STANDS[res.next.location] && !a.dream) {
      const sc = g.clock.shichen, day = g.clock.day;
      for (const x of [a, b]) x.override = { place: res.next.location, activity: `与${(x === a ? b : a).short}同去${res.next.location}`, day, sc };
      g.hud.note(`${a.short}与${b.short}结伴往${res.next.location}去`);
    }
    for (const [x, y] of [[a, b], [b, a]]) { x.state = 'idle'; x.partner = null; x.cool.set(y.id, g.clock.now); x.wanderT = 2 + Math.random() * 3; }
    this.active--;
  }

  // ------------------------------------------------------------ 玩家附近
  checkNear() {
    const g = this.g;
    if (!g.me || g.dialog.open) { g.labels.clearPrompt(); return; }
    let best = null, bd = 2.8;
    for (const n of g.npcs) {
      if (!n.fig.root.visible || n.dream !== g.me.inDream) continue;
      const d = Math.hypot(n.pos.x - g.me.pos.x, n.pos.z - g.me.pos.z);
      if (d < bd) { bd = d; best = n; }
    }
    if (this.near && this.near !== best) this.near.fig.setHighlight(false);
    this.near = best;
    if (best) {
      best.fig.setHighlight(true);
      g.labels.prompt(best.fig.root, best.state === 'talk' ? `${best.short}正与人说话` : `与${best.short}说话`);
    } else g.labels.clearPrompt();
  }
  addr(n) {
    const p = this.g.player;
    if (p.identity === '新丫鬟') return p.name;
    return p.name.slice(0, 1) + (p.gender === 'm' ? '公子' : '姑娘');
  }
  checkGreet() {
    const g = this.g;
    if (!g.me || g.dialog.open) return;
    for (const n of g.npcs) {
      if (!n.knowsPlayer || !n.free() || !n.fig.root.visible || n.dream !== g.me.inDream) continue;
      const d = Math.hypot(n.pos.x - g.me.pos.x, n.pos.z - g.me.pos.z);
      const last = this.greeted.get(n.id) ?? -1e9;
      if (d < 4.5 && g.clock.now - last > 300) {
        this.greeted.set(n.id, g.clock.now);
        const a = this.addr(n);
        const lines = n.met > 0
          ? [`${a}也来园里逛？`, `${a}，今儿可好？`, `咦，${a}又来了。`, `${a}，方才正想着你呢。`]
          : [`这位可是${g.player.name}？听${n.heardFrom || '人'}说起过。`, `你便是${g.player.name}罢？久闻了。`];
        n.fig.faceTo(g.me.pos.x, g.me.pos.z); n.fig.popIcon(n.met > 0 ? '喜' : '惊');
        g.labels.say(n.fig.root, lines[Math.floor(Math.random() * lines.length)], { color: n.d.colors.robe, hold: 1.2 });
        return;
      }
    }
  }

  // ------------------------------------------------------------ 轮询
  async pollEvents() {
    const evs = await api.events(this.evSeq).catch(() => []);
    for (const e of evs) {
      this.evSeq = Math.max(this.evSeq, e.seq);
      const n = this.g.byId[e.cid];
      if (e.type === 'reflect' && n) {
        n.thought = e.text;
        this.g.labels.thought(n.fig.root, e.text);
        this.g.hud.note(`${n.short}心想：${e.text}`, { kind: 'thought' });
        if (REC.on) REC.events.push({ type: 'reflect', t: { ...this.g.clock.time }, cid: e.cid, text: e.text });
      }
    }
  }
  async pollState() {
    const st = await api.state().catch(() => null);
    if (!st) return;
    this.g.rel?.merge(st);
    for (const a of st.agents) {
      const n = this.g.byId[a.id]; if (!n) continue;
      if (a.plan) n.plan = a.plan;
      if (a.appointment && a.appointment.day === this.g.clock.day) {
        n.override = { place: a.appointment.location, activity: `等${this.g.player.name}`, day: a.appointment.day, sc: a.appointment.shichen };
      }
      this.g.hud.setRoster(n.id, { where: n.dream ? '太虚幻境' : n.place, plan: n.plan, knows: a.knows_player });
    }
  }

  // ------------------------------------------------------------ 时辰事件
  async onShichen(sc) {
    const g = this.g;
    if (!g.started) return;
    g.audio?.bell();
    if (sc === '卯' && !this.replay) {
      const plans = await api.plan({ time: g.clock.time }).catch(() => ({}));
      for (const [id, p] of Object.entries(plans)) { const n = g.byId[id]; if (n) { n.plan = p; g.hud.setRoster(id, { plan: p }); } }
      g.hud.note('新的一日，园中各人都有了打算', { kind: 'big' });
    }
    if (sc === '亥') {
      const day = g.clock.day;
      let hm = this.replay ? this.replay.huimu(day) : null;
      if (!hm) hm = await api.huimu({ day }).catch(() => null);
      if (hm) { g.showHuimu(hm); if (REC.on && !this.replay) REC.events.push({ type: 'huimu', t: { ...g.clock.time }, day, hm }); }
    }
  }
}
