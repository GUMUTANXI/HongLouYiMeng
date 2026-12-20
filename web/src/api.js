// 后端接口封装。回放模式下由 replay.js 接管这些函数的返回值。
export const REC = { on: true, events: [] };   // 录制本局事件，供保存成回放

async function post(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${path} ${r.status}`);
  return r.json();
}
export const api = {
  world: () => fetch('/api/world').then((r) => r.json()),
  health: () => fetch('/api/health').then((r) => r.json()),
  state: () => fetch('/api/state').then((r) => r.json()),
  events: (since) => fetch(`/api/events?since=${since}`).then((r) => r.json()),
  memories: (cid) => fetch(`/api/memories/${cid}`).then((r) => r.json()),
  player: (p) => post('/api/player', p),
  converse: (b) => post('/api/converse', b),
  chatEnd: (b) => post('/api/chat/end', b),
  plan: (b) => post('/api/plan', b),
  huimu: (b) => post('/api/huimu', b),
  poetryStart: (b) => post('/api/poetry/start', b),
  poetryCompose: (b) => post('/api/poetry/compose', b),
  poetryJudge: (b) => post('/api/poetry/judge', b),
  saveReplay: (b) => post('/api/replays/save', b),
  replays: () => fetch('/api/replays').then((r) => r.json()),
  replay: (name) => fetch(`/api/replays/${name}`).then((r) => r.json()),
};

/** 流式对话：onEvent 依次收到 retrieval / delta / done / error */
export async function chatStream(body, onEvent) {
  const r = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const reader = r.body.getReader(), dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
      if (chunk.startsWith('data:')) { try { onEvent(JSON.parse(chunk.slice(5))); } catch { /* 忽略坏块 */ } }
    }
  }
}
