const prefKey = 'honglou.portraits';
const pref = { style: 'original', crop: 'standard' };
try {
  const saved = JSON.parse(localStorage.getItem(prefKey));
  if (saved?.style === 'pixel') pref.style = 'pixel';
  if (saved?.crop === 'close') pref.crop = 'close';
} catch { /* 本地存储不可用时仍可在本局切换。 */ }
document.documentElement.dataset.portraitStyle = pref.style;

export const portraitUrl = (id, style = pref.style) => `/portraits/${style === 'pixel' ? 'pixel/' : ''}${id}.png`;
const found = new Map();

export function checkPortrait(id) {
  const url = portraitUrl(id);
  if (found.has(url)) return found.get(url);
  const p = new Promise((res) => {
    const img = new Image();
    img.onload = () => res(url);
    img.onerror = () => res(null);
    img.src = url;
  });
  found.set(url, p);
  return p;
}

function flowerSVG(color, petals = 6, r = 46) {
  let s = '';
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * 360;
    s += `<ellipse cx="0" cy="${-r * 0.55}" rx="${r * 0.32}" ry="${r * 0.55}" transform="rotate(${a})" fill="${color}" fill-opacity="0.78"/>`;
  }
  s += `<circle r="${r * 0.2}" fill="#e9c46a"/>`;
  return s;
}
const PETALS = { 芙蓉: 5, 牡丹: 9, 榴花: 6, 杏花: 5, 海棠: 5, 红梅: 5, 菱花: 4, 莲: 8, 石榴: 6, 茉莉: 6, 老梅: 5 };

export function placeholderSVG(c) {
  const col = c.colors?.robe || '#8a6a5a', acc = c.colors?.accent || '#c9a24a';
  const petals = PETALS[c.flower] || 5;
  const short = c.short || c.name || '客';
  return `
  <svg viewBox="0 0 300 420" xmlns="http://www.w3.org/2000/svg" class="ph">
    <defs>
      <filter id="rough${c.id}"><feTurbulence baseFrequency="0.04" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="6"/></filter>
      <radialGradient id="wash${c.id}" cx="50%" cy="38%" r="60%"><stop offset="0" stop-color="${col}" stop-opacity="0.32"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="300" height="420" fill="#ece0c4"/>
    <rect width="300" height="420" fill="url(#wash${c.id})"/>
    <g transform="translate(150 150)" filter="url(#rough${c.id})">${flowerSVG(col, petals, 70)}</g>
    <g transform="translate(222 70) rotate(18)" filter="url(#rough${c.id})">${flowerSVG(acc, petals, 26)}</g>
    <text x="150" y="330" text-anchor="middle" font-family="MaShan, KaiTi, serif" font-size="${short.length > 2 ? 72 : 92}" fill="#2a221c">${short}</text>
    <g transform="translate(236 368)"><rect x="-22" y="-22" width="44" height="44" fill="#a62a22" rx="4"/><text y="9" text-anchor="middle" font-family="MaShan, KaiTi, serif" font-size="26" fill="#f3e6cc">${(c.flower || '').slice(0, 1) || '印'}</text></g>
    <text x="38" y="380" font-family="WenKai, KaiTi, serif" font-size="17" fill="#5a4a3c">${c.title || ''}</text>
  </svg>`;
}

// 每张立绘的脸部中心（占图宽、图高的比例），头像圆框据此对准脸
export const FACE = {
  baochai: [0.523, 0.257], baoyu: [0.507, 0.257], daiyu: [0.493, 0.26], keqing: [0.40, 0.206], liwan: [0.364, 0.297],
  miaoyu: [0.454, 0.238], player_f: [0.43, 0.257], player_m: [0.505, 0.218], qiaojie: [0.499, 0.268, 2.6],
  tanchun: [0.551, 0.202], xiangyun: [0.50, 0.224], xichun: [0.473, 0.244], xifeng: [0.49, 0.268], yingchun: [0.47, 0.274],
  yuanchun: [0.49, 0.306],
};
// 大圆章（红线谱）用的半身取景：[放大倍数, 中心相对脸的纵向偏移, 横向偏移]，让整个头连发饰都在圈里
export const MEDAL = {
  keqing: [1.8, -0.02, 0.045], tanchun: [1.8, -0.025, 0.05], yuanchun: [1.68, -0.04, 0], xifeng: [1.72, -0.035, 0],
  qiaojie: [1.62, -0.01, 0.01], miaoyu: [1.8, -0.02, 0.02],
};
// 第五稿的头像中心按每个人的姿势单独取点，标准名册放大 1.34 倍。
const pixelFace = {
  daiyu: [.5625, .3281], baoyu: [.4375, .3281], baochai: [.5104, .3125],
  xiangyun: [.4583, .3281], xifeng: [.5208, .3281], miaoyu: [.4063, .3281],
  tanchun: [.5104, .3203], yingchun: [.4896, .3281], xichun: [.4792, .375],
  yuanchun: [.4896, .3203], keqing: [.4167, .3281], liwan: [.4583, .3281],
  qiaojie: [.5313, .3438], player_f: [.5208, .3281], player_m: [.4688, .3281],
};

function framing(id, medal) {
  const close = pref.crop === 'close';
  if (pref.style === 'pixel') {
    const [x, y] = pixelFace[id] || [.5, .33];
    if (close) return [x, y + .04, medal ? 1.5 : 1.72];
    return [x, y + (medal ? .02 : 0), medal ? 1.12 : 1.34];
  }
  const [x, y, zoom = 3.1] = FACE[id] || [.5, .25];
  if (!medal) return [x, y, close ? zoom * 1.16 : zoom];
  if (close) return [x, y, zoom * .8];
  const [z, dy, dx] = MEDAL[id] || [1.8, -.02, 0];
  return [x + dx, y + dy, z];
}

/** 在圆心 (cx, cy)、半径 r 的圆里摆放立绘：返回 <image> 的 x, y, w, h */
export function medalBox(id, cx, cy, r) {
  const [fx, fy, z] = framing(id, true);
  const w = 2 * r * z, h = w * 4 / 3;
  return { x: cx - fx * w, y: cy - fy * h, w, h };
}
export function faceVars(id) {
  const [fx, fy, z] = framing(id, false);
  return `--fx:${fx};--fy:${fy};--z:${z}`;
}

// 名册和对话框会复用容器。快速切换画风或人物时，忽略旧的加载结果。
const portraits = new Map();
export async function fillPortrait(el, c) {
  if (portraits.get(el) !== c) el.innerHTML = placeholderSVG(c);
  portraits.set(el, c);
  const requested = portraitUrl(c.id);
  const url = await checkPortrait(c.id);
  if (portraits.get(el) !== c || requested !== portraitUrl(c.id)) return;
  el.innerHTML = url ? `<img src="${url}" alt="${c.name}" style="${faceVars(c.id)}">` : placeholderSVG(c);
}

// 标题页和园中菜单使用同一组偏好，各自展示自己的人物预览。
export function bindPortraitChoices(container, refreshPreview) {
  function refresh() {
    for (const b of container.querySelectorAll('[data-style], [data-crop]')) {
      b.setAttribute('aria-pressed', b.dataset.style === pref.style || b.dataset.crop === pref.crop);
    }
    refreshPreview(pref.style);
  }
  container.addEventListener('click', (e) => {
    const b = e.target.closest('[data-style], [data-crop]');
    if (!b || b.getAttribute('aria-pressed') === 'true') return;
    if (b.dataset.style) pref.style = b.dataset.style;
    else pref.crop = b.dataset.crop;
    document.documentElement.dataset.portraitStyle = pref.style;
    try { localStorage.setItem(prefKey, JSON.stringify(pref)); } catch { /* 仅本局 */ }
    refresh();
    for (const [el, c] of portraits) {
      if (el.isConnected) fillPortrait(el, c);
      else portraits.delete(el);
    }
  });
  refresh();
  return refresh;
}

let picker;
export function mountPortraitPicker(parent) {
  if (!picker) {
    picker = document.createElement('details');
    picker.className = 'portrait-picker';
    picker.innerHTML = `
      <summary title="切换立绘和头像裁切">立绘 · <span></span></summary>
      <div class="portrait-options">
        <span class="r-face"><img alt="黛玉头像预览"></span>
        <div role="group" aria-label="立绘风格">画风
          <button data-style="original">原版</button><button data-style="pixel">像素</button>
        </div>
        <div role="group" aria-label="头像裁切">裁切
          <button data-crop="standard">标准</button><button data-crop="close">特写</button>
        </div>
      </div>`;
    bindPortraitChoices(picker, () => {
      picker.querySelector('summary span').textContent = pref.style === 'pixel' ? '像素' : '原版';
      const sample = picker.querySelector('img');
      sample.src = portraitUrl('daiyu');
      sample.style.cssText = faceVars('daiyu');
    });
    document.addEventListener('pointerdown', (e) => {
      if (!picker.contains(e.target)) picker.open = false;
    });
    document.addEventListener('keydown', (e) => {
      if (picker.open && e.key === 'Escape') {
        e.stopPropagation();
        picker.open = false;
        picker.querySelector('summary').focus();
      }
    }, true);
  }
  picker.open = false;
  parent.appendChild(picker);
}
