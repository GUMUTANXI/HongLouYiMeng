// 脸部贴图：画布绘制，按脸型 + 表情缓存。贴在头部正前方的球冠上。
import * as THREE from 'three';

const cache = new Map();
export const EXPRESSIONS = ['平', '喜', '怒', '哀', '惊', '羞', '思', '眨'];

function eye(ctx, x, y, s, kind, lookX = 0) {
  ctx.save();
  if (kind === 'closed' || kind === 'happy') {
    ctx.strokeStyle = '#2a1a14'; ctx.lineWidth = s * 0.22; ctx.lineCap = 'round';
    ctx.beginPath();
    if (kind === 'happy') ctx.arc(x, y + s * 0.25, s * 0.55, Math.PI * 1.15, Math.PI * 1.85);
    else ctx.arc(x, y - s * 0.25, s * 0.55, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke(); ctx.restore(); return;
  }
  const rx = s * 0.52, ry = kind === 'wide' ? s * 0.82 : s * 0.7;
  // 眼白
  ctx.fillStyle = '#fffaf2'; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  // 瞳
  const g = ctx.createLinearGradient(x, y - ry, x, y + ry);
  g.addColorStop(0, '#1d120e'); g.addColorStop(1, '#5a3424');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x + lookX * s * 0.18, y + s * 0.06, rx * 0.86, ry * 0.88, 0, 0, Math.PI * 2); ctx.fill();
  // 高光
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x + lookX * s * 0.18 - rx * 0.3, y - ry * 0.35, s * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + lookX * s * 0.18 + rx * 0.3, y + ry * 0.35, s * 0.08, 0, Math.PI * 2); ctx.fill();
  // 上眼线
  ctx.strokeStyle = '#1a0f0b'; ctx.lineWidth = s * 0.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(x, y + s * 0.05, rx * 1.08, ry * 1.0, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  if (kind === 'half') { ctx.fillStyle = '#f6dccb'; ctx.fillRect(x - rx * 1.2, y - ry * 1.2, rx * 2.4, ry * 0.9); ctx.beginPath(); ctx.moveTo(x - rx * 1.1, y - ry * 0.3); ctx.lineTo(x + rx * 1.1, y - ry * 0.3); ctx.stroke(); }
  ctx.restore();
}

function draw(style, expr) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  const child = style === 'child', male = style === 'm';
  const s = child ? 40 : 34, ey = child ? 142 : 136, ex = child ? 50 : 48;
  // 腮红
  const blush = expr === '羞' ? 0.75 : expr === '喜' ? 0.45 : 0.28;
  for (const sx of [-1, 1]) {
    const g = ctx.createRadialGradient(128 + sx * 62, 168, 2, 128 + sx * 62, 168, 26);
    g.addColorStop(0, `rgba(240,120,130,${blush})`); g.addColorStop(1, 'rgba(240,120,130,0)');
    ctx.fillStyle = g; ctx.fillRect(128 + sx * 62 - 30, 138, 60, 60);
  }
  // 眉
  ctx.strokeStyle = '#3a2620'; ctx.lineCap = 'round'; ctx.lineWidth = male ? 7 : 4.5;
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    const bx = 128 + sx * ex, by = ey - s * 1.25;
    let tilt = 0, lift = 0;
    if (expr === '怒') tilt = 0.45; if (expr === '哀') tilt = -0.4; if (expr === '惊') lift = -6; if (expr === '思') tilt = sx > 0 ? -0.2 : 0.15;
    ctx.moveTo(bx - sx * 14, by + lift + tilt * -10 * sx * -1);
    ctx.quadraticCurveTo(bx, by - 5 + lift, bx + sx * 14, by + lift + tilt * 10);
    ctx.stroke();
  }
  // 眼
  const kind = expr === '眨' ? 'closed' : expr === '喜' ? 'happy' : expr === '羞' ? 'closed' : expr === '惊' ? 'wide' : expr === '思' ? 'half' : 'normal';
  const look = expr === '思' ? 0.8 : 0;
  for (const sx of [-1, 1]) eye(ctx, 128 + sx * ex, ey, s, kind, look);
  if (expr === '哀') { ctx.fillStyle = 'rgba(140,190,240,0.85)'; ctx.beginPath(); ctx.ellipse(128 + ex + 4, ey + s + 8, 4, 7, 0, 0, Math.PI * 2); ctx.fill(); }
  // 嘴
  ctx.strokeStyle = '#8a3a34'; ctx.fillStyle = '#b8504a'; ctx.lineWidth = 4.5;
  const my = child ? 196 : 194;
  ctx.beginPath();
  if (expr === '喜') { ctx.arc(128, my - 6, 10, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
  else if (expr === '惊') { ctx.ellipse(128, my, 5, 7, 0, 0, Math.PI * 2); ctx.fill(); }
  else if (expr === '怒' || expr === '哀') { ctx.arc(128, my + 8, 8, 1.2 * Math.PI, 1.8 * Math.PI); ctx.stroke(); }
  else if (expr === '羞') { ctx.moveTo(120, my); ctx.quadraticCurveTo(124, my - 4, 128, my); ctx.quadraticCurveTo(132, my + 4, 136, my); ctx.stroke(); }
  else { ctx.moveTo(122, my); ctx.quadraticCurveTo(128, my + 3, 134, my); ctx.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function faceTexture(style, expr) {
  const key = style + expr;
  if (!cache.has(key)) cache.set(key, draw(style, EXPRESSIONS.includes(expr) ? expr : '平'));
  return cache.get(key);
}

// 情绪符号（头顶浮出）
const iconCache = new Map();
export function emotionIcon(expr) {
  if (iconCache.has(expr)) return iconCache.get(expr);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const draws = {
    喜: () => { ctx.fillStyle = '#e8506a'; heart(ctx, 64, 66, 40); },
    怒: () => { ctx.strokeStyle = '#d23a2a'; ctx.lineWidth = 10; ctx.lineCap = 'round'; for (const [a, b] of [[30, 30], [98, 30], [30, 98], [98, 98]]) { ctx.beginPath(); ctx.moveTo(a, b); ctx.quadraticCurveTo(64, 64, a + (64 - a) * 0.55, b + (64 - b) * 0.55); ctx.stroke(); } },
    哀: () => { ctx.fillStyle = '#6aa6e6'; ctx.beginPath(); ctx.moveTo(64, 18); ctx.bezierCurveTo(100, 70, 92, 110, 64, 110); ctx.bezierCurveTo(36, 110, 28, 70, 64, 18); ctx.fill(); },
    惊: () => { ctx.fillStyle = '#e0a020'; ctx.font = 'bold 96px serif'; ctx.fillText('！', 64, 70); },
    羞: () => { ctx.strokeStyle = '#e8708a'; ctx.lineWidth = 8; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(28 + i * 26, 40); ctx.lineTo(40 + i * 26, 88); ctx.stroke(); } },
    思: () => { ctx.fillStyle = '#4a4a4a'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(34 + i * 30, 70, 9, 0, Math.PI * 2); ctx.fill(); } },
    诗: () => { ctx.fillStyle = '#2a221c'; ctx.font = '84px "MaShan", serif'; ctx.fillText('诗', 64, 70); },
    茶: () => { ctx.fillStyle = '#5a7a4a'; ctx.font = '84px "MaShan", serif'; ctx.fillText('茶', 64, 70); },
    画: () => { ctx.fillStyle = '#3d5a80'; ctx.font = '84px "MaShan", serif'; ctx.fillText('画', 64, 70); },
    眠: () => { ctx.fillStyle = '#6a7aa0'; ctx.font = 'bold 60px serif'; ctx.fillText('z', 50, 80); ctx.font = 'bold 40px serif'; ctx.fillText('z', 86, 44); },
  };
  (draws[expr] || draws['思'])();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  iconCache.set(expr, t);
  return t;
}
function heart(ctx, x, y, s) {
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.7);
  ctx.bezierCurveTo(x - s * 1.4, y - s * 0.2, x - s * 0.6, y - s * 1.2, x, y - s * 0.45);
  ctx.bezierCurveTo(x + s * 0.6, y - s * 1.2, x + s * 1.4, y - s * 0.2, x, y + s * 0.7); ctx.fill();
}
