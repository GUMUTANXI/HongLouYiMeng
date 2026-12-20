// 开场：标题 → 金陵十二钗正册（判词翻页）→ 建角 → 入园。
import { placeholderSVG, checkPortrait } from './portrait.js';
import { mountPortraitAlbum } from './portraitAlbum.js';

const IDENTITIES = [
  ['远亲', '远房表亲', '从南边来投亲，新近住进园中客房'],
  ['刘姥姥亲戚', '乡下亲戚', '跟着刘姥姥进府，被凤姐留下帮几日忙'],
  ['新丫鬟', '新进丫鬟', '新拨进园子当差，各处跑腿传话'],
  ['书生', '寒门书生', '替宝玉往园中送书帖，偶得入园'],
  ['入梦人', '入梦之人', '不知从何处入梦而来，言语与园中人大不相同'],
];
const ROBES = ['#4f7a8a', '#8a4f6a', '#6a7a4a', '#a8623a', '#5a5a8a', '#3d5a66'];

export function titleScreen({ onStart, onReplay, hasReplay }) {
  const el = document.createElement('div');
  el.id = 'title';
  el.innerHTML = `
    <div class="t-mist"></div>
    <div class="t-main">
      <h1><span>红</span><span>楼</span><span>一</span><span>梦</span></h1>
      <p class="t-sub">第四十二回之后　深秋　大观园</p>
      <p class="t-lead">金陵十二钗与宝玉在园中起居、往来、交谈，<br>各自记得原著里经历过的事。你可以化名入园，与她们相识。</p>
      <div class="t-btns"><button class="t-go">入梦</button>${hasReplay ? '<button class="t-replay">看一段回放</button>' : ''}</div>
    </div>
    <div class="t-foot">大观园　·　DeepSeek　·　生成式智能体 + RAG</div>`;
  document.getElementById('ui').appendChild(el);
  mountPortraitAlbum(el);
  requestAnimationFrame(() => el.classList.add('in'));
  el.querySelector('.t-go').addEventListener('click', () => { el.classList.add('out'); setTimeout(() => el.remove(), 900); onStart(); });
  el.querySelector('.t-replay')?.addEventListener('click', () => { el.classList.add('out'); setTimeout(() => el.remove(), 900); onReplay(); });
}

export function fateBook(characters, onDone) {
  const byId = Object.fromEntries(characters.map((c) => [c.id, c]));
  const split = (v) => v.split(/[，。！？；]/).filter(Boolean);
  // 每一页（一个对开）：右页判词，左页画像。线装书从右往左读，翻页时左页抬起翻向右侧。
  const spreads = [{ cover: true }];
  spreads.push({ ids: ['daiyu', 'baochai'], verse: byId.daiyu.verse });
  for (const id of ['yuanchun', 'tanchun', 'xiangyun', 'miaoyu', 'yingchun', 'xichun', 'xifeng', 'qiaojie', 'liwan', 'keqing']) spreads.push({ ids: [id], verse: byId[id].verse });
  spreads.push({ ids: ['baoyu'], verse: '开辟鸿蒙，谁为情种？都只为风月情浓。', coda: true });
  const total = spreads.length;

  const el = document.createElement('div');
  el.id = 'book';
  el.innerHTML = `
    <div class="b-hint">太虚幻境　薄命司</div>
    <div class="b-stage">
      <div class="b-board"></div>
      <div class="b-stack"></div>
      <div class="b-spread"><div class="b-page b-left"></div><div class="b-page b-right"></div><div class="b-gutter"></div></div>
      <div class="b-ribbon"></div>
    </div>
    <div class="b-foot"><span class="b-count"></span><button class="b-skip">跳过</button></div>`;
  document.getElementById('ui').appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  const left = el.querySelector('.b-left'), right = el.querySelector('.b-right'), stage = el.querySelector('.b-stage');

  const xinkou = (n) => `<div class="b-xin"><i class="yuwei"></i><span>金陵十二钗正册</span><i class="yuwei down"></i><em>${n}</em></div>`;
  const cn = (n) => { const d = '零一二三四五六七八九'; return n <= 10 ? (n === 10 ? '十' : d[n]) : n < 20 ? '十' + d[n - 10] : d[Math.floor(n / 10)] + '十' + (n % 10 ? d[n % 10] : ''); };
  const imgHTML = async (id) => { const u = await checkPortrait(id); return u ? `<img src="${u}" alt="">` : placeholderSVG(byId[id]); };

  async function contentOf(i) {
    const p = spreads[i];
    if (p.cover) {
      return {
        right: `<div class="b-frame">${xinkou('序')}<div class="b-title"><h2>金陵十二钗正册</h2><p>太虚幻境薄命司藏</p></div></div>`,
        left: `<div class="b-frame">${xinkou('序')}<div class="b-cols">${split('满纸荒唐言，一把辛酸泪。都云作者痴，谁解其中味！').map((l, k) => `<span style="--d:${0.3 + k * 0.4}s">${l}</span>`).join('')}</div></div>`,
      };
    }
    const imgs = await Promise.all(p.ids.map(imgHTML));
    // 左页：人物登场卡（大字名、朱印雅号、立绘破框、底色晕染）
    const card = (id, k) => {
      const c = byId[id];
      return `<div class="h-card" style="--c:${c.colors?.robe || '#8a6a5a'}">
        <div class="h-wash"></div>
        <div class="h-fig">${imgs[k]}</div>
        <div class="h-id"><div class="h-name">${c.name}</div><div class="h-title">${c.title}</div></div>
        <div class="h-home">${c.home}<i></i>${c.emblem}</div>
      </div>`;
    };
    return {
      right: `<div class="b-frame">${xinkou(cn(i))}<div class="b-cols">${split(p.verse).map((l, k) => `<span style="--d:${0.35 + k * 0.45}s">${l}</span>`).join('')}</div>
               <span class="b-src">${p.coda ? '第五回　红楼梦曲 · 引子' : '第五回　金陵十二钗正册判词'}</span></div>`,
      left: `<div class="b-frame">${xinkou(cn(i))}<div class="b-cards n${p.ids.length}">${p.ids.map(card).join('')}</div></div>`,
    };
  }

  let i = 0, busy = false, timer;
  const count = () => { el.querySelector('.b-count').textContent = i === 0 ? '册首' : `第${cn(i)}页　共${cn(total - 1)}页`; };
  async function show(n) {
    const c = await contentOf(n);
    left.innerHTML = c.left; right.innerHTML = c.right; count();
  }
  async function turn() {
    if (busy) return;
    if (i >= total - 1) return finish();
    busy = true;
    const next = await contentOf(i + 1);
    // 翻页：左页作为书叶抬起，背面是下一页的右页
    const leaf = document.createElement('div');
    leaf.className = 'b-leaf';
    leaf.innerHTML = `<div class="b-face front b-page">${left.innerHTML}<i class="shade"></i></div><div class="b-face back b-page">${next.right}<i class="shade"></i></div>`;
    stage.appendChild(leaf);
    left.innerHTML = next.left;            // 下面露出的是下一页的左页
    i += 1; count();
    leaf.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], { duration: 1100, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards' })
      .finished.then(() => { right.innerHTML = next.right; leaf.remove(); busy = false; });
    // 停留到判词写完再多看一会儿：翻页 1.1 秒 + 逐行墨迹（每行错开 0.45 秒、每行 1.1 秒）+ 1.3 秒
    const lines = split(spreads[i].verse || '').length;
    timer = setTimeout(turn, 1100 + 350 + Math.max(0, lines - 1) * 450 + 1100 + (i === total - 1 ? 2100 : 1300));
  }
  const finish = () => { clearTimeout(timer); el.classList.add('out'); setTimeout(() => el.remove(), 800); onDone(); };
  el.querySelector('.b-skip').addEventListener('click', (e) => { e.stopPropagation(); finish(); });
  stage.addEventListener('click', () => { clearTimeout(timer); turn(); });
  show(0).then(() => { timer = setTimeout(turn, 3600); });
}

export function creation(onDone) {
  const el = document.createElement('div');
  el.id = 'create';
  let gender = 'f', identity = '远亲', robe = ROBES[0];
  el.innerHTML = `
    <div class="c-card">
      <h2>入园之人</h2>
      <label class="c-row"><span>名字</span><input class="c-name" maxlength="6" value="云客"></label>
      <div class="c-row"><span>性别</span><div class="c-seg"><button data-g="f" class="on">女子</button><button data-g="m">男子</button></div></div>
      <div class="c-row top"><span>身份</span><div class="c-ids">${IDENTITIES.map(([k, t, d], i) => `<button data-i="${k}" class="${i ? '' : 'on'}"><b>${t}</b><em>${d}</em></button>`).join('')}</div></div>
      <div class="c-row"><span>衣色</span><div class="c-robes">${ROBES.map((c, i) => `<button data-c="${c}" style="background:${c}" class="${i ? '' : 'on'}"></button>`).join('')}</div></div>
      <p class="c-note">园中人会按你的身份称呼你、对待你；你说过的话会被她们记住，也可能被转述给别人。</p>
      <button class="c-go">入园</button>
    </div>`;
  document.getElementById('ui').appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  const pick = (sel, attr, cb) => el.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => { el.querySelectorAll(sel).forEach((x) => x.classList.toggle('on', x === b)); cb(b.dataset[attr]); }));
  pick('.c-seg button', 'g', (v) => { gender = v; });
  pick('.c-ids button', 'i', (v) => { identity = v; });
  pick('.c-robes button', 'c', (v) => { robe = v; });
  el.querySelector('.c-go').addEventListener('click', () => {
    const name = el.querySelector('.c-name').value.trim() || '无名氏';
    el.classList.add('out'); setTimeout(() => el.remove(), 800);
    onDone({ name, gender, identity, robe });
  });
}
