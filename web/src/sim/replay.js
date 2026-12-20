import { esc } from '../escape.js';
// 回放：按游戏时间重演录好的一局（不调用大模型，断网也能演示）。
import { STANDS } from '../world/layout.js';

const T = (t) => t.day * 1440 + t.minute;

export class Replay {
  constructor(game, data) {
    this.g = game;
    this.events = [...data.events].sort((a, b) => T(a.t) - T(b.t));
    this.i = 0;
    this.pendingTalk = new Map();
    this.chatQueue = [];
  }
  start() {
    const g = this.g;
    g.clock.speed = 2;
    if (this.events.length) {
      const first = T(this.events[0].t) - 40;
      g.clock.day = Math.floor(first / 1440); g.clock.minute = Math.max(first % 1440, 300);
    }
    g.hud.toast('<b>回放</b>正在重演录好的一局：对话、消息与感悟都按原样重现。', 6);
    g.hud.note('回放开始', { kind: 'big' });
  }
  huimu(day) { return this.events.find((e) => e.type === 'huimu' && e.day === day)?.hm || null; }

  update() {
    const g = this.g, now = g.clock.now;
    // 提前安排：对谈双方先往约定地点走
    for (let k = this.i; k < Math.min(this.events.length, this.i + 6); k++) {
      const e = this.events[k];
      if (e.type === 'converse' && !e._sched && now >= T(e.t) - 60 && STANDS[e.where]) {
        e._sched = true;
        for (const id of [e.a, e.b]) { const n = g.byId[id]; if (n && !n.dream) n.override = { place: e.where, activity: n.activity, day: e.t.day, sc: g.clock.shichen }; }
      }
    }
    while (this.i < this.events.length && now >= T(this.events[this.i].t)) {
      const e = this.events[this.i++];
      if (e.type === 'converse') this.playTalk(e);
      else if (e.type === 'chat') this.chatQueue.push(e);
      else if (e.type === 'chatEnd') this.playChat(e);
      else if (e.type === 'reflect') { const n = g.byId[e.cid]; if (n) { g.labels.thought(n.fig.root, e.text); g.hud.note(`${n.short}心想：${e.text}`, { kind: 'thought' }); } }
    }
    if (this.i >= this.events.length && !this.ended) { this.ended = true; setTimeout(() => g.hud.toast('<b>回放结束</b>可以继续自由行走。', 5), 4000); }
  }
  playTalk(e) {
    const g = this.g, a = g.byId[e.a], b = g.byId[e.b];
    if (!a || !b) return;
    const go = () => {
      if (!a.free() || !b.free()) { setTimeout(go, 800); return; }
      if (Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) > 4) { b.pos.set(a.pos.x + 1.6, a.pos.y, a.pos.z + 0.6); b.snapY(); b.route = []; }
      // 导演镜头：飞过去跟拍这段对谈（玩家正在对话时不打断）
      if (!g.dialog.open && a.dream === !!g.me?.inDream) {
        g.rig.follow = null;
        g.rig.flyTo(a.pos.toArray(), { dist: 20, pitch: 0.82, secs: 1.6, onDone: () => { g.rig.follow = a.fig.root; } });
      }
      g.director.talk(a, b, e.res).then(() => { if (!g.dialog.open) setTimeout(() => { if (!g.dialog.open && g.rig.follow === a.fig.root) g.rig.follow = g.me.fig.root; }, 1500); });
    };
    go();
  }
  async playChat(end) {
    const g = this.g, n = g.byId[end.cid];
    const lines = this.chatQueue.filter((c) => c.cid === end.cid);
    this.chatQueue = this.chatQueue.filter((c) => c.cid !== end.cid);
    if (!n || !lines.length) return;
    // 把玩家带到对方身边
    if (n.dream !== g.me.inDream) return;
    g.me.place(n.pos.x + 1.4, n.pos.z + 1.0);
    g.rig.follow = null;
    g.rig.flyTo(n.pos.toArray(), { dist: 16, pitch: 0.86, secs: 1.2, onDone: () => { g.rig.follow = g.me.fig.root; } });
    n.state = 'chat'; n.fig.faceTo(g.me.pos.x, g.me.pos.z); g.me.fig.faceTo(n.pos.x, n.pos.z);
    const aff0 = end.res.aff0 ?? g.rel.agent(n.id).affinity;
    await g.dialog.showScripted(n, {
      player: g.player, clock: g.clock,
      onTurn: (npc, l) => { g.rel.onTurn(npc.id, l.affinity); if (l.delta) g.labels.affinity(npc.fig.root, l.delta); },
    }, lines);
    n.state = 'idle';
    const net = g.rel.onChatEnd(n.id, end.res, aff0);
    if (net) { g.labels.affinity(n.fig.root, net); g.dialog.setAff?.(end.res.affinity, 0); }
    g.hud.toast(`<b>${n.short}记下了</b>${esc(end.res.memory)}${net ? `<br><em class="${net > 0 ? 'aff-up' : 'aff-down'}">这一回好感 ${net > 0 ? '+' : '−'}${Math.abs(net)}</em>` : ''}`, 5);
  }
}
