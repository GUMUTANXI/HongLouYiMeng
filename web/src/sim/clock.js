// 游戏时钟：一个时辰（120 游戏分钟）≈ 50 秒；亥时至寅时自动快进。
export const SHICHEN = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const DAY_ORDER = ['卯', '辰', '巳', '午', '未', '申', '酉', '戌'];
const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

export class Clock {
  constructor() {
    this.day = 0;
    this.minute = 8 * 60 + 20;   // 辰时末
    this.speed = 1;              // 玩家选择的倍速
    this.paused = false;
    this.listeners = { shichen: [], day: [] };
    this.lastSc = this.shichen;
  }
  get hour() { return this.minute / 60; }
  get shichen() { return SHICHEN[Math.floor(((this.minute + 60) % 1440) / 120)]; }
  get scIndex() { return DAY_ORDER.indexOf(this.shichen); }          // -1 表示夜里
  get night() { return this.minute >= 21 * 60 || this.minute < 5 * 60; }
  get now() { return this.day * 1440 + this.minute; }
  /** 当前时辰内的进度 0..1 */
  get scProgress() { return (((this.minute + 60) % 120) / 120); }
  get time() { return { day: this.day, minute: Math.floor(this.minute) }; }
  label() { return `第${CN_NUM[this.day] || this.day + 1}日 · ${this.shichen}时`; }
  on(ev, fn) { this.listeners[ev].push(fn); }
  rate() {
    // 游戏分钟 / 现实秒
    const base = 120 / 50;
    return base * this.speed * (this.night ? 8 : 1);
  }
  tick(dt) {
    if (this.paused) return;
    this.minute += dt * this.rate();
    if (this.minute >= 1440) { this.minute -= 1440; this.day += 1; this.listeners.day.forEach((f) => f(this.day)); }
    const sc = this.shichen;
    if (sc !== this.lastSc) { this.lastSc = sc; this.listeners.shichen.forEach((f) => f(sc)); }
  }
}
