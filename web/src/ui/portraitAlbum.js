import { bindPortraitChoices, faceVars, portraitUrl } from './portrait.js';
import './portraitAlbum.css';

const cast = [
  ['keqing', '秦可卿', '拈海棠'], ['daiyu', '林黛玉', '接落花'], ['baoyu', '贾宝玉', '赠春枝'],
  ['baochai', '薛宝钗', '折金桂'], ['xifeng', '王熙凤', '摇朱扇'], ['xiangyun', '史湘云', '簪花笑'],
  ['miaoyu', '妙玉', '奉清茶'], ['yuanchun', '贾元春', '捧榴花'], ['tanchun', '贾探春', '执笔临帖'],
  ['xichun', '贾惜春', '画园景'], ['yingchun', '贾迎春', '拈白子'], ['liwan', '李纨', '读诗稿'],
  ['qiaojie', '巧姐', '抱佛手'], ['player_f', '女客', '挥手相迎'], ['player_m', '男客', '携卷入园'],
];
const steps = ['起形', '勾线', '眉眼', '衣裳', '手与物', '点染'];
// 笔迹按图层从底到顶存放，头部先着色，衣裳随后画在头部下方。
const stageForLayer = [0, 1, 3, 2, 4, 5];
const times = [0, 1600, 4500, 7600, 11100, 13700, 15400];
const end = times.at(-1);

export function mountPortraitAlbum(title) {
  const section = document.createElement('section');
  section.className = 'portrait-album';
  section.setAttribute('aria-label', '选择立绘');
  section.innerHTML = `
    <div class="album-heading">立绘画风</div>
    <div class="album-pair">
      <button data-style="original"><img alt=""><span>原版</span></button>
      <button data-style="pixel"><img alt=""><span>像素</span></button>
    </div>
    <div class="album-nav"><button aria-label="上一人">‹</button>
      <select aria-label="预览人物">${cast.map(([, name], i) => `<option value="${i}">${name}</option>`).join('')}</select>
      <button aria-label="下一人">›</button>
    </div>
    <div class="album-crop" role="group" aria-label="头像裁切">
      <span class="r-face"><img alt="头像预览"></span>头像裁切
      <button data-crop="standard">标准</button><button data-crop="close">特写</button>
    </div>
    <button class="open-painting">查看像素立绘过程　›</button>`;
  title.appendChild(section);
  const select = section.querySelector('select');
  const refresh = bindPortraitChoices(section, () => {
    const [id] = cast[select.selectedIndex];
    for (const b of section.querySelectorAll('[data-style]')) {
      b.querySelector('img').src = portraitUrl(id, b.dataset.style);
    }
    const face = section.querySelector('.r-face img');
    face.src = portraitUrl(id);
    face.style.cssText = faceVars(id);
  });
  select.onchange = refresh;
  section.querySelectorAll('.album-nav button').forEach((b, i) => {
    b.onclick = () => {
      select.selectedIndex = (select.selectedIndex + (i ? 1 : -1) + cast.length) % cast.length;
      refresh();
    };
  });
  section.querySelector('.open-painting').onclick = () => {
    openPainting(title, select.selectedIndex, (index) => {
      select.selectedIndex = index;
      refresh();
    });
  };
}

// 逐层记录的像素笔迹。头部为尺寸、调色板和各层长度，每次落笔占三字节（位置、色号）。
function readPainting(buffer, canvas) {
  const bytes = new Uint8Array(buffer), view = new DataView(buffer);
  const [w, h, colors, count] = bytes;
  if (w !== 96 || h !== 128 || count !== steps.length) throw new Error('无效画稿');
  const ctx = canvas.getContext('2d');
  const palette = new Uint32Array(buffer, 4, colors);
  let offset = 4 + colors * 4 + count * 4;
  const layers = Array.from({ length: count }, (_, i) => {
    const len = view.getUint32(4 + colors * 4 + i * 4, true);
    const layer = { start: offset, len, pixels: ctx.createImageData(w, h), done: 0 };
    offset += len * 3;
    return layer;
  });
  if (offset !== buffer.byteLength) throw new Error('画稿不完整');
  const sheet = document.createElement('canvas');
  sheet.width = w;
  sheet.height = h;
  const surface = sheet.getContext('2d');
  return (ms) => {
    ctx.clearRect(0, 0, w, h);
    const index = steps.findIndex((_, i) => ms <= times[i + 1]);
    for (let i = 0; i < layers.length; i++) {
      const stage = stageForLayer[i];
      if (stage > index || (i === 0 && index >= 2) || (i === 1 && index >= 5)) continue;
      const layer = layers[i];
      const pixels = new Uint32Array(layer.pixels.data.buffer);
      const fraction = (ms - times[stage]) / (times[stage + 1] - times[stage]);
      const n = stage < index ? layer.len : Math.floor(layer.len * Math.min(1, fraction / .88));
      if (n < layer.done) { pixels.fill(0); layer.done = 0; }
      for (; layer.done < n; layer.done++) {
        const pos = layer.start + layer.done * 3;
        pixels[view.getUint16(pos, true)] = palette[bytes[pos + 2]];
      }
      surface.putImageData(layer.pixels, 0, 0);
      ctx.globalAlpha = i === 0 && index > 0 ? .18 : i === 1 && index > 1 ? .40 : 1;
      ctx.drawImage(sheet, 0, 0);
    }
    return index;
  };
}

function openPainting(title, initial, onPick) {
  const dialog = document.createElement('dialog');
  dialog.className = 'painting';
  dialog.setAttribute('aria-label', '像素立绘过程');
  dialog.innerHTML = `
    <div class="painting-page">
      <div class="painting-sheet"><canvas width="96" height="128"></canvas><span role="status"></span></div>
      <div class="painting-controls">
        <header>像素立绘过程<button aria-label="关闭画册">收起</button></header>
        <h2></h2>
        <div class="painting-list">${cast.map(([, name], i) => `<button data-person="${i}">${name}</button>`).join('')}</div>
        <div class="painting-steps">${steps.map((s, i) => `<button data-step="${i}">${s}</button>`).join('')}</div>
        <input type="range" min="0" max="${end}" value="0" aria-label="绘画进度">
        <div class="painting-play"><button class="play">暂停</button><button class="restart">从头播放</button>
          <select aria-label="播放速度"><option value=".5">半速</option><option value="1" selected>常速</option><option value="2">两倍速</option></select>
        </div>
        <small>按图层重放像素笔迹，点选步骤可停下细看。</small>
      </div>
    </div>`;
  title.appendChild(dialog);
  const find = s => dialog.querySelector(s);
  const canvas = find('canvas'), seek = find('input'), play = find('.play');
  const people = [...dialog.querySelectorAll('[data-person]')];
  const stages = [...dialog.querySelectorAll('[data-step]')];
  const controls = [...stages, seek, play, find('.restart'), find('select')];
  let draw, frame, last, request, ms = 0, running = false;
  function show(time) {
    ms = Math.max(0, Math.min(time, end));
    seek.value = ms;
    const index = draw(ms);
    for (const [i, b] of stages.entries()) b.setAttribute('aria-pressed', i === index);
  }
  function tick(now) {
    if (!running) return;
    show(ms + Math.min(120, Math.max(0, now - last)) * Number(find('select').value));
    last = now;
    if (ms >= end) setPlaying(false);
    else frame = requestAnimationFrame(tick);
  }
  function setPlaying(value) {
    cancelAnimationFrame(frame);
    running = value;
    play.textContent = running ? '暂停' : ms >= end ? '再看一遍' : '继续';
    if (!running) return;
    if (ms >= end) show(0);
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  async function choose(i) {
    request?.abort();
    const { signal } = request = new AbortController();
    const [id, name, action] = cast[i];
    setPlaying(false);
    onPick(i);
    people.forEach((b, j) => b.setAttribute('aria-pressed', i === j));
    controls.forEach(b => b.disabled = true);
    find('h2').textContent = name + ' · ' + action;
    find('[role=status]').textContent = '展纸中…';
    canvas.getContext('2d').clearRect(0, 0, 96, 128);
    try {
      const response = await fetch('/portraits/strokes/' + id + '.bin', { signal });
      if (!response.ok) throw new Error('读取失败');
      const buffer = await response.arrayBuffer();
      if (signal.aborted) return;
      draw = readPainting(buffer, canvas);
      find('[role=status]').textContent = '';
      controls.forEach(b => b.disabled = false);
      show(0);
      setPlaying(true);
    } catch {
      if (!signal.aborted) find('[role=status]').textContent = '未能打开画稿，点人名重试';
    }
  }
  people.forEach((b, i) => b.onclick = () => choose(i));
  stages.forEach((b, i) => b.onclick = () => { show(times[i + 1]); setPlaying(false); });
  seek.oninput = () => { show(Number(seek.value)); setPlaying(false); };
  play.onclick = () => setPlaying(!running);
  find('.restart').onclick = () => { show(0); setPlaying(true); };
  find('header button').onclick = () => dialog.close();
  dialog.onclose = () => { request.abort(); setPlaying(false); dialog.remove(); };
  dialog.showModal();
  choose(initial);
}
