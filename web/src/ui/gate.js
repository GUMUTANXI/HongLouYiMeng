import { esc } from '../escape.js';
// 入梦转场：云雾缭绕 → 花窗光圈浮现 →「入梦」→ 圈心洞开，镜头穿过云层俯冲到人物。
import gsap from 'gsap';

const NAMES = ['黛', '钗', '元', '探', '云', '妙', '迎', '惜', '凤', '巧', '纨', '卿'];

export function cloudCanvas(w, h, seed, tint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const x = r() * w, y = h * (0.25 + r() * 0.6), rad = 60 + r() * 160;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(${tint},0.30)`); g.addColorStop(0.6, `rgba(${tint},0.12)`); g.addColorStop(1, `rgba(${tint},0)`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  return c.toDataURL();
}

function sigil() {
  // 中圈：十二瓣海棠花窗 + 内外两道环 + 十二钗小字
  let petals = '';
  for (let i = 0; i < 12; i++) {
    const a = i * 30;
    // 外层尖瓣 + 错开 15° 的内层小瓣，像一扇海棠花窗
    petals += `<g transform="rotate(${a})"><path d="M0,-156 C16,-140 22,-122 0,-102 C-22,-122 -16,-140 0,-156Z" class="g-petal"/>
      <path d="M0,-150 L0,-110" class="g-vein"/><circle cx="0" cy="-96" r="3" class="g-dot"/></g>
      <g transform="rotate(${a + 15})"><path d="M0,-134 C10,-124 13,-114 0,-104 C-13,-114 -10,-124 0,-134Z" class="g-petal inner"/></g>`;
  }
  let lattice = '';
  for (let i = 0; i < 24; i++) lattice += `<line x1="0" y1="-92" x2="0" y2="-78" transform="rotate(${i * 15})" class="g-tick"/>`;
  const glyphs = NAMES.map((n, i) => `<text transform="rotate(${i * 30 + 15}) translate(0,-170)" class="g-name">${n}</text>`).join('');
  return `
  <svg viewBox="-260 -260 520 520" class="g-svg">
    <defs>
      <filter id="g-smoke" x="-50%" y="-50%" width="200%" height="200%">
        <feTurbulence type="fractalNoise" baseFrequency="0.012 0.02" numOctaves="3" seed="4"><animate attributeName="seed" values="1;2;3;4;5;6;7;8" dur="2.4s" repeatCount="indefinite"/></feTurbulence>
        <feDisplacementMap in="SourceGraphic" scale="46"/>
        <feGaussianBlur stdDeviation="3"/>
      </filter>
      <radialGradient id="g-void"><stop offset="0" stop-color="#0b0612" stop-opacity="1"/><stop offset="0.7" stop-color="#1a0f24" stop-opacity="0.95"/><stop offset="1" stop-color="#2a1838" stop-opacity="0"/></radialGradient>
      <linearGradient id="g-fire" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a3c"/><stop offset="0.5" stop-color="#c22a4a"/><stop offset="1" stop-color="#7a3aa8"/></linearGradient>
    </defs>
    <circle r="120" fill="url(#g-void)" class="g-voidc"/>
    <g class="g-smoke-rot"><circle r="200" fill="none" stroke="url(#g-fire)" stroke-width="34" filter="url(#g-smoke)" opacity="0.85"/>
      <circle r="214" fill="none" stroke="#e86a8a" stroke-width="6" filter="url(#g-smoke)" opacity="0.6"/></g>
    <g class="g-inner">${petals}${lattice}<circle r="104" class="g-ring"/><circle r="158" class="g-ring thin"/></g>
    <g class="g-names">${glyphs}<circle r="182" class="g-ring dash"/></g>
  </svg>`;
}

/**
 * dreamGate({ name, identity, onReveal, onDone })
 * onReveal 在圈心洞开时调用（此时开始镜头俯冲）
 */
export function dreamGate({ name, identity, onReveal, onDone }) {
  const el = document.createElement('div');
  el.id = 'gate';
  el.innerHTML = `
    <div class="g-sky"></div>
    <div class="g-cloud c1" style="background-image:url(${cloudCanvas(1600, 900, 7, '235,220,245')})"></div>
    <div class="g-cloud c2" style="background-image:url(${cloudCanvas(1600, 900, 19, '255,235,240')})"></div>
    <div class="g-cloud c3" style="background-image:url(${cloudCanvas(1600, 900, 31, '210,200,235')})"></div>
    <div class="g-ringwrap">${sigil()}</div>
    <div class="g-text"><h2><span>入</span><span>梦</span></h2>
      <div class="g-id"><i></i><b>${esc(name)}</b><em>${esc(identity)}</em><i></i></div>
      <p class="g-when">《红楼梦》第四十二回之后　·　深秋</p><p class="g-small">太虚幻境　→　大观园</p></div>`;
  document.getElementById('ui').appendChild(el);
  const ring = el.querySelector('.g-ringwrap'), text = el.querySelector('.g-text');
  const mask = { r: 0 };
  const applyMask = () => {
    const m = mask.r <= 0 ? 'none' : `radial-gradient(circle at 50% 41%, transparent ${mask.r}px, #000 ${mask.r + 90}px)`;
    el.style.maskImage = m; el.style.webkitMaskImage = m;
  };
  const tl = gsap.timeline({ onComplete: () => { el.remove(); onDone?.(); } });
  tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.9, ease: 'power2.out' })
    .fromTo(ring, { scale: 0.45, opacity: 0, rotate: -40 }, { scale: 1, opacity: 1, rotate: 0, duration: 1.6, ease: 'expo.out' }, 0.35)
    .fromTo(el.querySelectorAll('.g-text h2 span'), { opacity: 0, y: -18, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.1, stagger: 0.28, ease: 'power3.out' }, 1.0)
    .fromTo(text, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: 'power1.out' }, 0.8)
    .fromTo(el.querySelectorAll('.g-id, .g-when, .g-small'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.8, stagger: 0.22 }, 1.6)
    .fromTo(el.querySelectorAll('.g-id i'), { scaleX: 0 }, { scaleX: 1, duration: 0.9, ease: 'power2.out' }, 1.7)
    .add(() => onReveal?.(), 3.3)
    // 圈心洞开：遮罩挖出的圆孔急速扩张，光圈放大淡出，云层向两侧散开
    .to(mask, { r: Math.hypot(innerWidth, innerHeight), duration: 2.4, ease: 'power3.in', onUpdate: applyMask }, 3.3)
    .to(ring, { scale: 5, opacity: 0, duration: 2.2, ease: 'power3.in' }, 3.3)
    .to(text, { opacity: 0, y: 40, duration: 0.8, ease: 'power2.in' }, 3.3)
    .to(el.querySelector('.c1'), { xPercent: -45, opacity: 0, duration: 2.4, ease: 'power2.in' }, 3.3)
    .to(el.querySelector('.c2'), { xPercent: 45, opacity: 0, duration: 2.4, ease: 'power2.in' }, 3.3)
    .to(el.querySelector('.c3'), { scale: 2.2, opacity: 0, duration: 2.4, ease: 'power2.in' }, 3.3);
  return tl;
}
