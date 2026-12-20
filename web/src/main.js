import { esc } from './escape.js';
// 红楼一梦 · 大观园生成式智能体小镇 —— 前端入口
import * as THREE from 'three';
import gsap from 'gsap';
import { api, REC } from './api.js';
import { Audio } from './audio/audio.js';
import { Figure, figureFor } from './chars/figure.js';
import { createEnvironment, U } from './engine/env.js';
import { CameraRig, createRenderer } from './engine/renderer.js';
import { Clock } from './sim/clock.js';
import { Director } from './sim/director.js';
import { inBuilding, NPC } from './sim/npc.js';
import { affWord as affWordOf, Relations } from './sim/relations.js';
import { Player } from './sim/player.js';
import { Replay } from './sim/replay.js';
import { Dialog } from './ui/dialog.js';
import { Hud } from './ui/hud.js';
import { creation, fateBook, titleScreen } from './ui/intro.js';
import { Labels } from './ui/labels.js';
import { dreamGate } from './ui/gate.js';
import { storyScroll, warpFx } from './ui/warp.js';
import { MapScroll, MemoryBook, Poetry, RedThread, showHuimu } from './ui/panels.js';
import { setPlaqueFontReady } from './world/architecture.js';
import { buildGarden } from './world/buildings.js';
import { SPAWN, STANDS, TAIXU } from './world/layout.js';
import { Particles } from './world/particles.js';
import { buildTaixu } from './world/taixu.js';
import { buildSky } from './world/clouds.js';
import { buildPaths, buildTerrain, buildWater, walkH } from './world/terrain.js';
import { Vegetation } from './world/vegetation.js';

const params = new URLSearchParams(location.search);
const sub = (t) => { const el = document.querySelector('.loader-sub'); if (el) el.textContent = t; };

async function loadWorld() {
  try { return await api.world(); } catch { return await (await fetch('/world.json')).json(); }
}

async function boot() {
  sub('研墨铺纸……');
  try { await Promise.all([document.fonts.load('40px MaShan'), document.fonts.load('20px WenKai')]); setPlaqueFontReady(); } catch { /* 字体失败也能跑 */ }
  const R = createRenderer(document.getElementById('gl'));
  const { scene, camera, renderer } = R;
  const env = createEnvironment(renderer, scene, { preset: 'day' });
  sub('堆山凿池……');
  await new Promise((r) => setTimeout(r, 20));
  const terrain = buildTerrain();
  scene.add(terrain, buildWater(), buildPaths());
  sub('起造亭台楼阁……');
  await new Promise((r) => setTimeout(r, 20));
  const veg = new Vegetation();
  const garden = buildGarden(veg);
  veg.scatter();
  scene.add(garden.root, veg.build());
  const taixu = buildTaixu(); scene.add(taixu);
  const sky = buildSky(scene);
  // 掀屋顶：人在屋檐下时屋顶渐隐成半透明虚影（每座屋顶独立材质，互不影响）
  const roofs = [];
  scene.updateMatrixWorld(true);
  for (const root of [garden.root, taixu]) root.traverse((o) => {
    if (!o.userData.roof) return;
    const box = new THREE.Box3().setFromObject(o);
    const mats = [], meshes = [];
    o.traverse((m) => {
      if (!m.isMesh) return;
      meshes.push(m);
      m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone();
      (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => mats.push(x));
    });
    roofs.push({ o, mats, meshes, box: box.clone().expandByScalar(0.3), x0: box.min.x - 0.6, x1: box.max.x + 0.6, z0: box.min.z - 0.6, z1: box.max.z + 0.6, k: 1 });
  });
  const roofRay = new THREE.Ray(), roofHit = new THREE.Vector3();
  const particles = new Particles(scene);
  // 夜里：离镜头最近的几盏灯笼投出暖光
  const lamps = Array.from({ length: 6 }, () => { const l = new THREE.PointLight('#ffae66', 0, 16, 2); scene.add(l); return l; });
  let lampT = 0;
  sub('请众姊妹入园……');
  const world = await loadWorld();

  const rig = new CameraRig(camera, renderer.domElement);
  const clock = new Clock();
  const labels = new Labels(camera);
  const audio = new Audio();
  const npcs = world.characters.map((c) => new NPC(c, figureFor(c), scene));
  const byId = Object.fromEntries(npcs.map((n) => [n.id, n]));
  // 同一处出生的人围成一圈站开，免得叠在一起
  const born = {};
  for (const n of npcs) (born[(n.dream ? '梦' : '') + n.place] ??= []).push(n);
  for (const list of Object.values(born)) {
    if (list.length < 2) continue;
    list.forEach((n, i) => {
      const s = n.stand(n.place), a = (i / list.length) * Math.PI * 2 + 0.5;
      for (const r of [1.4, 1.9, 1.0]) {
        const x = s[0] + Math.cos(a) * r, z = s[1] + Math.sin(a) * r;
        if (n.dream || (walkH(x, z) !== null && !inBuilding(x, z))) { n.pos.set(x, 0, z); n.snapY(); break; }
      }
    });
  }
  // 人与人的碰撞：两两相距不足一个身位就沿连线推开；正在说话的人站定，只推另一方
  const BODY = 0.8;
  function separate() {
    const B = [];
    for (const n of npcs) if (n.fig.root.visible && n.state !== 'sleep') B.push({ p: n.pos, dream: n.dream, fixed: n.state === 'talk' || n.state === 'chat' || n.hold > 0, n });
    if (G.me) B.push({ p: G.me.pos, dream: !!G.me.inDream, fixed: dialog.open || G.travel, me: true });
    const move = (b, mx, mz) => {
      const x = b.p.x + mx, z = b.p.z + mz;
      if (b.me ? G.me.ok(x, z) : (b.dream || (walkH(x, z) !== null && !inBuilding(x, z)))) { b.p.x = x; b.p.z = z; }
    };
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const A = B[i], C = B[j];
      if (A.dream !== C.dream || (A.fixed && C.fixed)) continue;
      let dx = C.p.x - A.p.x, dz = C.p.z - A.p.z;
      const d = Math.hypot(dx, dz);
      if (d >= BODY) continue;
      if (d < 1e-3) { const a = (i * 7 + j * 3) % 6.28; dx = Math.cos(a); dz = Math.sin(a); } else { dx /= d; dz /= d; }
      const push = BODY - d, wa = A.fixed ? 0 : C.fixed ? 1 : 0.5, wc = C.fixed ? 0 : A.fixed ? 1 : 0.5;
      if (wa) move(A, -dx * push * wa, -dz * push * wa);
      if (wc) move(C, dx * push * wc, dz * push * wc);
    }
  }
  for (const n of npcs) labels.nameTag(n.fig.root, n.short, n.d.colors.robe, n.dream ? '梦魂' : '');

  const G = window.G = {
    THREE, scene, camera, rig, env, R, garden, veg, world, npcs, byId, clock, labels, audio, gsap,
    player: { name: '' }, me: null, started: false, dialogNpc: null, dream: 0, dreamGoal: 0,
    showHuimu, walkPlayerTo: (place) => G.me && G.me.walkTo(...STANDS[place]),
  };
  const director = G.director = new Director(G);
  const rel = G.rel = new Relations(G);
  const dialog = G.dialog = new Dialog({ onClose: (n) => endChat(n) });

  // ---------------------------------------------------------- 标题镜头
  rig.target.set(0, 0, -4); rig.goal.copy(rig.target); rig.dist = rig.distGoal = 150; rig.pitch = rig.pitchGoal = 0.72; rig.yaw = rig.yawGoal = 0.5;
  let titleHour = 16.6;

  // ---------------------------------------------------------- 进园
  const ID_LABEL = { 远亲: '远房表亲', 刘姥姥亲戚: '乡下亲戚', 新丫鬟: '新进丫鬟', 书生: '寒门书生', 入梦人: '入梦之人' };
  async function enter(profile, { replay = null, gate = true } = {}) {
    profile = { ...profile, name: String(profile.name || '云客').slice(0, 8),
      robe: /^#[0-9a-f]{6}$/i.test(profile.robe) ? profile.robe : '#4f7a8a',
      identity: Object.hasOwn(ID_LABEL, profile.identity) ? profile.identity : '远亲' };
    G.player = profile;
    api.player(profile).catch(() => {});
    const fig = new Figure({ id: 'player', colors: { robe: profile.robe, trim: '#efe6d6', accent: '#c9a24a' }, gender: profile.gender, style: profile.gender === 'm' ? 'm' : 'default' });
    const me = G.me = new Player(fig, scene, rig, veg.colliders);
    me.place(...SPAWN);
    fig.yaw = fig.yawGoal = Math.PI;   // 面朝北边的牌楼
    labels.nameTag(fig.root, profile.name, profile.robe, '你');
    const welcome = () => G.hud.toast(`<b>入园</b>沿着石子路往里走走，遇见谁都可以按 E 说话；点左侧头像可瞬移过去。`, 7);
    const story = () => storyScroll({ name: profile.name, identity: ID_LABEL[profile.identity] || profile.identity, onDone: welcome });
    // 镜头：入梦转场时先悬在高空，圈心洞开时俯冲到人物
    rig.follow = null;
    const dive = (secs) => rig.flyTo([SPAWN[0], 0.6, SPAWN[1] - 3], { dist: 27, pitch: 0.52, secs, onDone: () => { rig.follow = fig.root; rig.liftGoal = 3.6; } });
    if (gate) {
      rig.flight = null;
      rig.target.set(SPAWN[0], 0, SPAWN[1] - 30); rig.goal.copy(rig.target);
      rig.dist = rig.distGoal = 240; rig.pitch = rig.pitchGoal = 1.4; rig.yaw = rig.yawGoal = 0;
      document.getElementById('ui').classList.add('gating');
      dreamGate({ name: profile.name, identity: replay ? '回放' : (ID_LABEL[profile.identity] || profile.identity),
        onReveal: () => dive(3.6),
        onDone: () => { document.getElementById('ui').classList.remove('gating'); if (!replay) setTimeout(story, 1600); } });
    } else dive(3.6);
    rig.yawGoal = 0;
    G.hud = new Hud({
      characters: world.characters,
      onSpeed: (s) => { clock.speed = s; },
      onPause: (p) => { clock.paused = p; },
      onFollow: (id) => (replay ? follow(id) : warpTo(id)),
      actions: [
        ['map', '图', '大观园图（点地名可前往）', () => G.map.show()],
        ['thread', '缘', '红线：消息如何在园中传开', () => G.thread.show()],
        ['mem', '忆', '记忆簿：每个人的记忆流', () => G.memory.show(director.near?.id || G.followId)],
        ['poem', '诗', '海棠诗社', () => startPoetry()],
        ['dream', '梦', '梦游太虚幻境', () => toggleDream()],
        ['sound', '音', '声音开关', () => { const on = audio.toggle(); G.hud.toast(on ? '琴声起' : '琴声歇', 1.5); }],
        ['rec', '录', '把这一局存为回放', () => saveReplay()],
      ],
    });
    G.map = new MapScroll(G); G.thread = new RedThread(G); G.memory = new MemoryBook(G); G.poetry = new Poetry(G);
    G.started = true;
    audio.start();
    if (replay) { director.replay = new Replay(G, replay); director.replay.start(); }
    G.hud.note(`${profile.name}入园`, { kind: 'big' });
    if (replay || !gate) setTimeout(welcome, 3800);
    if (!replay) api.plan({ time: clock.time }).then((plans) => { for (const [id, p] of Object.entries(plans || {})) { if (byId[id]) { byId[id].plan = p; G.hud.setRoster(id, { plan: p }); } } }).catch(() => {});
  }

  // ---------------------------------------------------------- 对话
  function openChat(n) {
    if (!n || dialog.open || n.state === 'talk') return;
    G.dialogNpc = n;
    n.state = 'chat'; n.route = []; n.fig.speed = 0;
    n.fig.faceTo(G.me.pos.x, G.me.pos.z); G.me.fig.faceTo(n.pos.x, n.pos.z);
    n.fig.greet(); setTimeout(() => G.me.fig.greet(), 300);
    G.me.enabled = false; G.me.route = [];
    document.getElementById('ui').classList.add('chatting');
    rig.distGoal = 16; rig.pitchGoal = 0.86;
    rig.follow = { position: new THREE.Vector3().lerpVectors(G.me.pos, n.pos, 0.5) };
    n.aff0 = rel.agent(n.id).affinity;
    dialog.show(n, {
      player: G.player, clock, hud: G.hud,
      onTurn: (npc, ev) => { rel.onTurn(npc.id, ev.affinity); if (ev.delta) { labels.affinity(npc.fig.root, ev.delta); audio.chime?.(ev.delta > 0 ? 0.35 : 0.15); } },
      onLine: (npc, text, x) => { if (REC.on) REC.events.push({ type: 'chat', t: { ...clock.time }, cid: npc.id, text, say: x.text, hidden: x.hidden, emotion: x.emotion, mind: x.mind, affinity: x.affinity, delta: x.delta }); },
    });
  }
  async function endChat(n) {
    G.me.enabled = true;
    document.getElementById('ui').classList.remove('chatting');
    rig.follow = G.me.fig.root; rig.distGoal = 30; rig.pitchGoal = 0.82;
    n.state = 'idle'; G.dialogNpc = null;
    const res = await api.chatEnd({ cid: n.id, time: clock.time }).catch(() => null);
    if (res && res.memory) {
      const net = rel.onChatEnd(n.id, res, n.aff0);
      const affLine = net ? `<br><em class="${net > 0 ? 'aff-up' : 'aff-down'}">这一回好感 ${net > 0 ? '+' : '−'}${Math.abs(net)}，如今「${affWordOf(res.affinity)}」</em>` : '';
      G.hud.toast(`<b>${n.short}记下了</b>${esc(res.memory)}${affLine}${res.appointment ? `<br><em>约定：${esc(res.appointment.shichen)}时 ${esc(res.appointment.location)}</em>` : ''}`, 6);
      G.hud.note(`${n.short}与${G.player.name}说了一回话`);
      if (res.appointment) {
        n.override = { place: res.appointment.location, activity: `等${G.player.name}`, day: res.appointment.day, sc: res.appointment.shichen };
        G.hud.note(`${n.short}约你${esc(res.appointment.shichen)}时在${esc(res.appointment.location)}相见`, { kind: 'big' });
      }
      if (REC.on) REC.events.push({ type: 'chatEnd', t: { ...clock.time }, cid: n.id, res: { ...res, aff0: n.aff0 } });
    }
  }
  addEventListener('keydown', (e) => {
    if (!G.started || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.code === 'KeyE') openChat(director.near);
    if (e.code === 'KeyQ') rig.rotate(-1);
    if (e.code === 'KeyR') rig.rotate(1);
    if (e.code === 'KeyM') G.map.show();
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && rig.follow !== G.me.fig.root && !dialog.open) { rig.follow = G.me.fig.root; G.followId = null; }
  });

  // 点击移动 / 点人
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  let downAt = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { if (e.button === 0) downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!G.started || e.button !== 0 || !downAt || dialog.open) return;
    if (Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    mouse.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1);
    ray.setFromCamera(mouse, camera);
    // 先找人
    let hitNpc = null, best = 1e9;
    for (const n of npcs) {
      if (!n.fig.root.visible) continue;
      const c = n.pos.clone().add(new THREE.Vector3(0, 1, 0));
      const d = ray.ray.distanceToPoint(c);
      if (d < 1.0 && ray.ray.origin.distanceTo(c) < best) { best = ray.ray.origin.distanceTo(c); hitNpc = n; }
    }
    if (hitNpc) {
      if (Math.hypot(hitNpc.pos.x - G.me.pos.x, hitNpc.pos.z - G.me.pos.z) < 3) openChat(hitNpc);
      else if (hitNpc.dream === G.me.inDream) G.me.walkTo(hitNpc.pos.x + 1, hitNpc.pos.z + 1);
      return;
    }
    const hits = ray.intersectObject(G.me.inDream ? taixu : terrain, true);
    if (hits.length) { const p = hits[0].point; G.me.walkTo(p.x, p.z); rig.follow = G.me.fig.root; }
  });

  // ---------------------------------------------------------- 跟随、太虚、诗社、回放
  function follow(id) {
    const n = byId[id]; if (!n) return;
    G.followId = id;
    if (n.dream !== !!G.me?.inDream) { G.hud.toast(`${n.short}在${n.dream ? '太虚幻境' : '园中'}，按「梦」印可往返`, 3); }
    rig.follow = null;
    rig.flyTo(n.pos.toArray(), { dist: 22, pitch: 0.7, secs: 1.8, onDone: () => { rig.follow = n.fig.root; } });
  }
  // 点头像瞬移：云雾合拢 →「寻 某某」→ 落在她身旁（必要时穿过太虚幻境）
  const toScreen = (p) => { const v = new THREE.Vector3(p.x, p.y + 1, p.z).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
  function warpTo(id) {
    const n = byId[id];
    if (!n || !G.me || G.travel || dialog.open || document.getElementById('warp')) return;
    if (n.dream === !!G.me.inDream && Math.hypot(n.pos.x - G.me.pos.x, n.pos.z - G.me.pos.z) < 3.2) { G.hud.toast(`${n.short}就在身边，按 E 说话`, 2.5); return; }
    G.travel = true; G.followId = null; n.hold = 9;
    // 她此刻所在：太虚幻境，或园中离她最近的地名
    let where = '太虚幻境';
    if (!n.dream) {
      let best = 9;
      where = '园中';
      for (const [k, s] of Object.entries(STANDS)) {
        if (['太虚幻境', '薄命司', '孽海情天'].includes(k)) continue;
        const d = Math.hypot(s[0] - n.pos.x, s[1] - n.pos.z);
        if (d < best) { best = d; where = k; }
      }
    }
    warpFx({
      title: `寻${n.short}`, sub: where, color: n.d.colors?.robe || '#a8322a',
      from: toScreen(G.me.pos), to: () => [innerWidth / 2, innerHeight / 2],
      onCovered: () => {
        n.hold = 8;   // 她停下脚步等你，不再自顾走开
        if (n.dream !== !!G.me.inDream) {
          G.me.inDream = n.dream; G.dreamGoal = n.dream ? 1 : 0;
          G.hud.seals.querySelector('[data-k="dream"]').textContent = n.dream ? '园' : '梦';
        }
        // 在她身旁找一块能站、且与她之间没有墙隔着的地方（优先落在镜头一侧，好看清两人）
        const reach = (x, z) => {
          if (!G.me.ok(x, z)) return false;
          const d = Math.hypot(x - n.pos.x, z - n.pos.z), k = Math.ceil(d / 0.25);
          for (let i = 1; i < k; i++) { const t = i / k; if (!G.me.ok(n.pos.x + (x - n.pos.x) * t, n.pos.z + (z - n.pos.z) * t) && t > 0.35) return false; }
          return true;
        };
        let spot = null;
        for (const [dx, dz] of [[1.2, 1.3], [-1.2, 1.3], [1.6, 0], [-1.6, 0], [0, 1.8], [1.4, -1.2], [-1.4, -1.2], [0, -1.8], [2.4, 2.2], [-2.4, 2.2], [2.8, 0], [-2.8, 0]]) {
          if (reach(n.pos.x + dx, n.pos.z + dz)) { spot = [n.pos.x + dx, n.pos.z + dz]; break; }
        }
        G.me.place(...(spot || [n.pos.x + 1.2, n.pos.z + 1.3]));
        G.me.route = []; G.me.held.clear();
        G.me.fig.faceTo(n.pos.x, n.pos.z);
        rig.flight = null; rig.follow = G.me.fig.root; rig.lift = rig.liftGoal = 1.2;
        rig.target.copy(G.me.pos); rig.goal.copy(G.me.pos);
        rig.dist = 34; rig.distGoal = 24; rig.pitch = rig.pitchGoal = 0.84;
      },
      onDone: () => {
        G.travel = false; G.focus = { n, until: performance.now() / 1000 + 8 };
        n.fig.faceTo(G.me.pos.x, G.me.pos.z); n.fig.greet(); setTimeout(() => G.me.fig.greet(), 250);
        G.hud.toast(`已到${n.short}身边（${where}）　按 E 说话`, 3.5);
      },
    });
  }
  function toggleDream() {
    if (!G.me || G.travel) return;
    G.travel = true;
    const going = !G.me.inDream;
    const fade = R.grade.uniforms.uFade;
    gsap.to(fade, { value: 1, duration: 1.1, ease: 'power2.in', onComplete: () => {
      G.me.inDream = going;
      if (going) G.me.place(TAIXU.x, TAIXU.z + 12); else G.me.place(...STANDS['沁芳亭']);
      G.dreamGoal = going ? 1 : 0;
      rig.target.copy(G.me.pos); rig.goal.copy(G.me.pos); rig.follow = G.me.fig.root;
      rig.dist = going ? 60 : 30; rig.distGoal = going ? 34 : 30;
      gsap.to(fade, { value: 0, duration: 1.6, ease: 'power2.out', onComplete: () => { G.travel = false; } });
      G.hud.note(going ? `${G.player.name}梦入太虚幻境` : `${G.player.name}梦醒回园`, { kind: 'big' });
      G.hud.seals.querySelector('[data-k="dream"]').textContent = going ? '园' : '梦';
    } });
  }
  function startPoetry() {
    const ids = ['liwan', 'daiyu', 'baochai', 'baoyu', 'xiangyun', 'tanchun', 'yingchun'];
    G.poetry.show(ids);
  }
  async function saveReplay() {
    const data = { player: G.player, events: REC.events, savedAt: Date.now() };
    const r = await api.saveReplay(data).catch(() => null);
    G.hud.toast(r ? `<b>已存为回放</b>${r.saved}　共 ${REC.events.length} 段` : '存回放失败', 3);
  }

  // ---------------------------------------------------------- 开场
  const replays = await api.replays().catch(() => []);
  const begin = () => fateBook(world.characters, () => creation((p) => enter(p)));
  if (params.has('chars')) {
    // 人物展示页：13 人 + 玩家排成一排，循环演示见礼、手势、表情
    for (const n of npcs) n.fig.detach();
    const figs = world.characters.map((c) => figureFor(c));
    figs.push(new Figure({ id: 'player', colors: { robe: '#4f7a8a', trim: '#efe6d6', accent: '#c9a24a' }, gender: 'f', style: 'default' }));
    figs.forEach((f, i) => { f.root.position.set(6 + i * 2.0, 0.55, 17); f.attach(scene); f.yaw = f.yawGoal = 0; });
    const cam = (params.get('cam') || '19,17,17,0.42,0').split(',').map(Number);
    rig.target.set(cam[0], 0, cam[1]); rig.goal.copy(rig.target); rig.dist = rig.distGoal = cam[2]; rig.pitch = rig.pitchGoal = cam[3]; rig.yaw = rig.yawGoal = cam[4];
    titleHour = Number(params.get('hour') || 10);
    const ex = ['平', '喜', '怒', '哀', '惊', '羞', '思'];
    setInterval(() => figs.forEach((f, i) => {
      const r = Math.random();
      if (r < 0.3) f.greet(); else if (r < 0.5) f.gesture();
      f.setExpression(ex[(i + Math.floor(performance.now() / 2000)) % ex.length], 1.8);
      if (r > 0.8) f.popIcon(['喜', '思', '惊', '诗', '茶'][i % 5]);
    }), 2000);
    G.showcase = figs;
    G.stillCam = true;
    document.getElementById('labels').style.display = 'none';
  } else if (params.has('auto')) enter({ name: params.get('name') || '云客', gender: 'f', identity: params.get('id') || '远亲', robe: '#4f7a8a' }, { gate: params.has('gate') });
  else titleScreen({
    hasReplay: replays.length > 0,
    onStart: begin,
    onReplay: async () => { const data = await api.replay(replays[replays.length - 1].name); REC.on = false; enter(data.player, { replay: data }); },
  });

  // ---------------------------------------------------------- 主循环
  let last = performance.now() / 1000, frames = 0, hudT = 0, roofT = 0;
  const flag = garden.special['稻香村']?.userData.flag;
  function frame() {
    const now = performance.now() / 1000, dt = Math.min(now - last, 0.1); last = now;
    U.uTime.value = now;
    if (G.started) clock.tick(dt);
    window.__simSpeed = clock.speed;
    G.dream += (G.dreamGoal - G.dream) * Math.min(1, dt * 1.5);
    const hour = G.started ? clock.hour : (params.get('hour') ? Number(params.get('hour')) : titleHour);
    env.forHour(hour, Math.max(G.dream, Number(params.get('dream') || 0)));
    if (!G.started && !rig.flight && !G.stillCam) rig.yawGoal += dt * 0.025;
    if (G.showcase) for (const f of G.showcase) { f.speed = params.get('walk') ? 1.2 : 0; f.update(dt, now); }
    const mul = Math.min(clock.paused ? 0 : clock.speed * (clock.night ? 4 : 1), 4);
    for (const n of npcs) n.update(dt * (clock.paused ? 0 : 1), now, clock, Math.max(mul, 0.0001));
    if (G.started) separate();
    G.me?.update(dt, now);
    director.update(dt);
    director.replay?.update(dt);
    particles.update(dt, rig.target);
    taixu.userData.update(dt);
    sky.update(dt, env);
    if (flag) flag.rotation.y = Math.sin(now * 1.3) * 0.25 + 0.2;
    if ((roofT -= dt) < 0) {
      roofT = 0.1;
      // 谁在屋檐下：玩家、对话对象、镜头拉近时的跟拍焦点（回放跟拍 NPC 也算）
      const who = [G.me?.pos, G.dialogNpc?.pos, director.near?.pos, G.focus && G.focus.until > now ? G.focus.n.pos : null, rig.dist < 45 && G.started ? rig.target : null].filter(Boolean);
      // 出生处抬高注视点看见牌楼；一离开广场就恢复
      if (rig.liftGoal > 1.2 && G.me && Math.hypot(G.me.pos.x - SPAWN[0], G.me.pos.z - SPAWN[1]) > 3) rig.liftGoal = 1.2;
      const cam = camera.position;
      const eyes = who.map((p) => new THREE.Vector3(p.x, p.y + 1.1, p.z));
      for (const rf of roofs) {
        // 人在屋檐下，或者屋顶挡在镜头与人之间，都让它虚化
        const inside = who.some((p) => p.x > rf.x0 && p.x < rf.x1 && p.z > rf.z0 && p.z < rf.z1) || eyes.some((p) => {
          roofRay.origin.copy(cam); roofRay.direction.subVectors(p, cam).normalize();
          return roofRay.intersectBox(rf.box, roofHit) && roofHit.distanceTo(cam) < p.distanceTo(cam) - 0.4;
        });
        const goal = inside ? 0 : 1;
        if (Math.abs(goal - rf.k) < 0.002) continue;
        rf.k += (goal - rf.k) * 0.28;
        if (Math.abs(goal - rf.k) < 0.01) rf.k = goal;
        const op = 0.3 + 0.7 * rf.k;
        for (const m of rf.mats) { m.transparent = op < 0.999; m.opacity = op; m.depthWrite = op > 0.9; }
        for (const m of rf.meshes) m.castShadow = op > 0.6;
      }
    }
    if ((lampT -= dt) < 0) {
      lampT = 0.5;
      const tg = rig.target, night = U.uNight.value;
      const near = night > 0.05 ? garden.lanterns.map((p) => [p, (p[0] - tg.x) ** 2 + (p[2] - tg.z) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, lamps.length) : [];
      lamps.forEach((l, i) => { const p = near[i]; l.visible = !!p; if (p) { l.position.set(p[0][0], p[0][1] - 0.2, p[0][2]); l.intensity = 38 * night; } });
    }
    labels.update(dt);
    if (G.hud && (hudT -= dt) < 0) { hudT = 0.25; G.hud.setClock(clock); audio.setNight(clock.night); }
    rig.update(dt);
    env.update(camera, rig.target);
    R.render(dt, now, rig.dist);
    if (++frames === 4) { document.getElementById('loader').classList.add('done'); window.__ready = true; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot().catch((e) => { console.error(e); sub('载入出错：' + e.message); });
