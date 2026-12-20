// 园中关系：谁认识你、好感几何、谁把你的事告诉了谁、今天谁和谁说过话。
// 现场模式由对谈 / 告辞 / 状态轮询更新，回放模式由录好的事件逐条喂入；「缘」图只读这里。
import { SHICHEN } from './clock.js';

// 第四十二回为止的旧有关系（静态）：[甲, 乙, 关系, 类别, 出处]
export const BONDS = [
  ['baoyu', 'daiyu', '知己', 'love', '自幼同起同坐，最是知心'],
  ['baoyu', 'baochai', '姨表', 'kin', '薛姨妈之女，金锁通灵之说'],
  ['daiyu', 'baochai', '金兰', 'friend', '第四十二回兰言解疑，从此亲厚'],
  ['baoyu', 'xiangyun', '青梅', 'friend', '自幼一处玩耍，叫他「爱哥哥」'],
  ['baoyu', 'yuanchun', '长姐', 'kin', '入宫前亲授读书，情同母子'],
  ['baoyu', 'tanchun', '兄妹', 'kin', '探春常托他从外头捎些玩意儿'],
  ['yingchun', 'tanchun', '姊妹', 'kin', '贾府三春'],
  ['tanchun', 'xichun', '姊妹', 'kin', '贾府三春'],
  ['xifeng', 'qiaojie', '母女', 'kin', '第四十二回请刘姥姥取名「巧姐」'],
  ['xifeng', 'baoyu', '嫂子', 'kin', '琏二奶奶，又是王夫人内侄女'],
  ['liwan', 'xifeng', '妯娌', 'kin', '一个寡居守节，一个管家理事'],
  ['liwan', 'tanchun', '诗社', 'poem', '探春发起海棠社，李纨自荐掌坛'],
  ['xiangyun', 'baochai', '同住', 'friend', '住蘅芜苑，宝钗替她筹办螃蟹宴'],
  ['daiyu', 'xiangyun', '拌嘴', 'friend', '笑她「咬舌子爱说话」'],
  ['miaoyu', 'baoyu', '品茶', 'friend', '第四十一回以绿玉斗斟茶'],
  ['miaoyu', 'daiyu', '品茶', 'friend', '第四十一回梯己茶，笑她尝不出水'],
  ['keqing', 'baoyu', '引梦', 'dream', '第五回在她房中梦游太虚幻境'],
  ['keqing', 'xifeng', '托梦', 'dream', '第十三回临去托梦凤姐'],
];
export const BOND_KIND = { love: '情', kin: '亲', friend: '友', poem: '社', dream: '梦' };

export const AFF_WORDS = ['厌烦', '冷淡', '寻常', '有好感', '投缘', '知己'];
export const affWord = (v) => AFF_WORDS[Math.min(5, Math.max(0, Math.floor((v + 10) * 6 / 21)))];

const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
export const timeLabel = (t) => t ? `第${CN[t.day] || t.day + 1}日${SHICHEN[Math.floor(((t.minute + 60) % 1440) / 120)]}时` : '';

export class Relations {
  constructor(game) {
    this.g = game;
    this.agents = {};     // id -> {knows, met, heardFrom, affinity, impression, appointment, memory}
    this.gossip = [];     // {from, to, text, time}
    this.talks = [];      // {a, b, topic, where, time, dab, dba}
    this.rel = {};        // 'a>b' -> 好感变化累计（人物之间）
  }
  agent(id) { return (this.agents[id] ??= { knows: false, met: 0, heardFrom: '', affinity: 0, impression: '', appointment: null, memory: '' }); }

  /** 写回 NPC 对象上的同名字段（问候、头像标记等处在用） */
  sync(id) {
    const s = this.agent(id), n = this.g.byId[id];
    if (!n) return;
    n.knowsPlayer = s.knows; n.met = s.met; n.heardFrom = s.heardFrom; n.affinity = s.affinity;
    this.g.hud?.setRoster(id, { knows: s.knows, affinity: s.knows ? s.affinity : null });
  }

  /** 两位人物对谈完毕 */
  onTalk(a, b, res, where, t) {
    const dab = Number(res.affinity_ab) || 0, dba = Number(res.affinity_ba) || 0;
    this.talks.push({ a, b, topic: res.topic || '闲话', where, time: timeLabel(t), dab, dba });
    if (dab) this.rel[`${a}>${b}`] = (this.rel[`${a}>${b}`] || 0) + dab;
    if (dba) this.rel[`${b}>${a}`] = (this.rel[`${b}>${a}`] || 0) + dba;
    for (const e of res.spread || []) {
      if (!this.gossip.some((x) => x.from === e.from && x.to === e.to && x.text === e.text)) this.gossip.push(e);
      const s = this.agent(e.to);
      if (!s.knows) { s.knows = true; s.heardFrom = this.g.byId[e.from]?.short || ''; }
      this.sync(e.to);
    }
  }

  /** 对话中每句话后的好感变化（现场模式） */
  onTurn(cid, affinity) {
    const s = this.agent(cid), delta = affinity - s.affinity;
    s.affinity = affinity; s.knows = true;
    this.sync(cid);
    return delta;
  }

  /** 玩家告辞：返回本次谈话的好感净变化 */
  onChatEnd(cid, res, startAffinity) {
    const s = this.agent(cid);
    const delta = (res.affinity ?? s.affinity) - (startAffinity ?? s.affinity);
    s.knows = true; s.met += 1; s.affinity = res.affinity ?? s.affinity;
    if (res.impression) s.impression = res.impression;
    if (res.memory) s.memory = res.memory;
    if (res.appointment) s.appointment = res.appointment;
    this.sync(cid);
    return delta;
  }

  /** 现场模式：用服务器状态校正（服务器为准） */
  merge(st) {
    if (!st) return;
    for (const a of st.agents || []) {
      const s = this.agent(a.id);
      Object.assign(s, { knows: !!a.knows_player, met: a.met || 0, heardFrom: a.heard_from || s.heardFrom, affinity: a.affinity || 0,
        impression: a.impression || s.impression, appointment: a.appointment || null });
      this.sync(a.id);
    }
    if ((st.gossip || []).length >= this.gossip.length) this.gossip = [...st.gossip];
    for (const [k, v] of Object.entries(st.relations || {})) this.rel[k] = v;
  }
}
