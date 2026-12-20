import { esc } from '../escape.js';
// 瞬移转场：云雾从四周合拢成一个圆孔收向人物 → 墨字「寻 某某」→ 在目的地重新散开。
// 以及入园后的「此时此地」卷轴：交代此刻是书中何时、园中发生了什么。
import gsap from 'gsap';
import { cloudCanvas } from './gate.js';

let cloudURL = null;

/**
 * warpFx({ title, sub, from: [x,y], to: () => [x,y], onCovered, onDone })
 * from/to 为屏幕坐标（像素）；onCovered 在云雾完全合拢时调用，此时搬动玩家与镜头。
 */
export function warpFx({ title, sub = '', color = '#a8322a', from, to, onCovered, onDone }) {
  cloudURL ??= cloudCanvas(1400, 900, 53, '120,96,130');
  const el = document.createElement('div');
  el.id = 'warp';
  el.innerHTML = `<div class="w-fog" style="background-image:url(${cloudURL})"></div><i class="w-ring"></i>
    <div class="w-text"><b>${esc(title)}</b>${sub ? `<em style="--c:${color}">${esc(sub)}</em>` : ''}</div>`;
  document.getElementById('ui').appendChild(el);
  const ring = el.querySelector('.w-ring'), text = el.querySelector('.w-text'), fog = el.querySelector('.w-fog');
  const R0 = Math.hypot(innerWidth, innerHeight);
  const st = { r: R0, x: from[0], y: from[1] };
  const apply = () => {
    const m = `radial-gradient(circle at ${st.x}px ${st.y}px, transparent ${st.r}px, #000 ${st.r + 110}px)`;
    el.style.maskImage = m; el.style.webkitMaskImage = m;
    ring.style.cssText = `left:${st.x}px;top:${st.y}px;width:${st.r * 2 + 60}px;height:${st.r * 2 + 60}px;opacity:${Math.min(1, st.r / 60) * (st.r < R0 * 0.8 ? 1 : 0)}`;
  };
  apply();
  const tl = gsap.timeline({ onComplete: () => { el.remove(); onDone?.(); } });
  tl.to(st, { r: 0, duration: 0.6, ease: 'power2.in', onUpdate: apply })
    .fromTo(fog, { scale: 1.25, rotate: -4 }, { scale: 1, rotate: 0, duration: 0.6, ease: 'power2.out' }, 0)
    .fromTo(text, { opacity: 0, scale: 0.9, filter: 'blur(6px)' }, { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 0.35, ease: 'power2.out' }, 0.5)
    .add(() => { onCovered?.(); const p = to(); st.x = p[0]; st.y = p[1]; }, 0.62)
    .to(text, { opacity: 0, y: -10, duration: 0.3, ease: 'power1.in' }, 1.15)
    .to(st, { r: R0, duration: 0.9, ease: 'power2.out', onUpdate: apply }, 1.25)
    .to(fog, { scale: 1.18, rotate: 3, duration: 0.9, ease: 'power1.in' }, 1.25);
  return tl;
}

/** 入园后的「此时此地」卷轴：自动展开，约 14 秒后或点「知道了」卷起 */
export function storyScroll({ name, identity, onDone }) {
  const lines = [
    '《红楼梦》第四十二回之后，深秋。',
    '刘姥姥二进大观园，前日方才辞去。',
    '老太太命惜春画一幅大观园图，',
    '众人替她告了一年的假。',
    '宝钗私下劝过黛玉，钗黛从此亲厚。',
    '海棠诗社已起，菊花诗才作罢。',
    '元妃在宫中，可卿已故，',
    '二人只在太虚幻境的梦里相见。',
  ];
  const el = document.createElement('div');
  el.id = 'story';
  el.innerHTML = `
    <div class="s-scroll"><i class="s-roll"></i>
      <div class="s-paper"><div class="s-cols">
        <h3>此时此地</h3>${lines.map((l, k) => `<p style="--d:${0.9 + k * 0.32}s">${l}</p>`).join('')}
        <p class="s-you" style="--d:${0.9 + lines.length * 0.32 + 0.2}s">你是「${esc(name)}」，${esc(identity)}。</p>
        <p class="s-you" style="--d:${0.9 + lines.length * 0.32 + 0.5}s">园中人只知第四十二回以前的事。</p>
      </div></div><i class="s-roll"></i></div>
    <button class="s-ok">知道了</button>`;
  document.getElementById('ui').appendChild(el);
  const paper = el.querySelector('.s-paper'), cols = el.querySelector('.s-cols'), ok = el.querySelector('.s-ok');
  const W = cols.scrollWidth + 56;
  let closing = false, timer;
  const close = () => {
    if (closing) return; closing = true; clearTimeout(timer);
    gsap.timeline({ onComplete: () => { el.remove(); onDone?.(); } })
      .to(ok, { opacity: 0, duration: 0.2 })
      .to(paper, { width: 0, duration: 0.8, ease: 'power3.in' }, 0)
      .to(el.querySelector('.s-scroll'), { opacity: 0, y: -14, duration: 0.4, ease: 'power1.in' }, 0.7);
  };
  gsap.timeline()
    .fromTo(el.querySelector('.s-scroll'), { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' })
    .fromTo(paper, { width: 0 }, { width: W, duration: 1.1, ease: 'power3.out' }, 0.35)
    .fromTo(ok, { opacity: 0 }, { opacity: 1, duration: 0.5 }, 2.6);
  ok.addEventListener('click', close);
  timer = setTimeout(close, 15000);
  return { close };
}
