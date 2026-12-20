from __future__ import annotations

import re
import json
import socket
import sys
import threading
import webbrowser

from fastapi import FastAPI, HTTPException, Request
from starlette.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from . import agents, llm
from .memory import World
from .paths import DATA_DIR, RUNS_DIR, WEB_DIST

app = FastAPI(title="红楼一梦小镇")
WORLD = World()
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])


@app.middleware("http")
async def local_requests(req: Request, call_next):
    if req.method == "POST":
        origin = req.headers.get("origin")
        if origin and origin not in {str(req.base_url).rstrip("/"), "http://localhost:5173", "http://127.0.0.1:5173"}:
            return JSONResponse({"detail": "Invalid origin"}, status_code=403)
        if req.headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
            return JSONResponse({"detail": "JSON required"}, status_code=415)
    response = await call_next(req)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; "
        "object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
    )
    return response


def _agent(cid: str):
    a = WORLD.agents.get(cid)
    if not a:
        raise HTTPException(404, f"no agent {cid}")
    return a


# ------------------------------------------------------------------ 基础
@app.get("/api/health")
async def health():
    return {"ok": True, "model": llm.MODEL, "has_key": bool(llm.CFG["api_key"])}


@app.get("/api/world")
async def world():
    w = dict(WORLD.world)
    w["cards"] = {a.id: {"简介": a.d["card"].get("简介", ""), "说话风格": a.d["card"].get("说话风格", ""),
                         "设定": a.d["card"]["设定"], "address": a.d["address"], "examples": a.d["examples"][:4],
                         "mem_count": len(a.memories)} for a in WORLD.agents.values()}
    return w


@app.post("/api/player")
async def set_player(req: Request):
    body = await req.json()
    name = (body.get("name") or "").strip()[:8] or "无名氏"
    WORLD.player = {"name": name, "gender": body.get("gender", "f"), "identity": body.get("identity", "远亲"),
                    "identity_desc": agents.IDENTITIES.get(body.get("identity", "远亲"), ""),
                    "look": body.get("look", {})}
    return WORLD.player


@app.get("/api/state")
async def state():
    return WORLD.state()


@app.get("/api/events")
async def events(since: int = 0):
    return [e for e in WORLD.events if e["seq"] > since]


@app.get("/api/memories/{cid}")
async def memories(cid: str):
    a = _agent(cid)
    mems = sorted(a.memories, key=lambda m: m["created"], reverse=True)
    return [{k: m.get(k) for k in ("id", "text", "kind", "importance", "chapter", "created", "source")} for m in mems]


# ------------------------------------------------------------------ 对话
def _sse(obj) -> str:
    return f"data: {json.dumps(obj, ensure_ascii=False)}\n\n"


@app.post("/api/chat")
async def chat(req: Request):
    body = await req.json()
    a = _agent(body["cid"])
    text = (body.get("text") or "").strip()[:300]

    async def gen():
        async for ev in agents.chat_stream(WORLD, a, text, body.get("time") or {}, body.get("location"), body.get("activity")):
            yield _sse(ev)

    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})


@app.post("/api/chat/end")
async def chat_end(req: Request):
    body = await req.json()
    res = await agents.end_chat(WORLD, _agent(body["cid"]), body.get("time") or {})
    return res or {}


@app.post("/api/converse")
async def converse(req: Request):
    b = await req.json()
    return await agents.converse(WORLD, _agent(b["a"]), _agent(b["b"]), b.get("time") or {}, b.get("location", ""),
                                 b.get("act_a", ""), b.get("act_b", ""))


@app.post("/api/plan")
async def plan(req: Request):
    b = await req.json()
    return await agents.plan_day(WORLD, b.get("time") or {})


@app.post("/api/huimu")
async def huimu(req: Request):
    b = await req.json()
    return await agents.huimu(WORLD, int(b.get("day", 0)))


# ------------------------------------------------------------------ 诗社
@app.post("/api/poetry/start")
async def poetry_start(req: Request):
    b = await req.json()
    return await agents.poetry_start(WORLD, b.get("ids", []), b.get("time") or {})


@app.post("/api/poetry/compose")
async def poetry_compose(req: Request):
    b = await req.json()
    return await agents.poetry_compose(WORLD, b.get("ids", []), b["title"], b.get("rhyme", ""))


@app.post("/api/poetry/judge")
async def poetry_judge(req: Request):
    b = await req.json()
    return await agents.poetry_judge(WORLD, b["title"], b["poems"])


# ------------------------------------------------------------------ 回放
@app.get("/api/replays")
async def replays():
    files = []
    for d in (DATA_DIR / "replays", RUNS_DIR):
        if d.exists():
            files += sorted(d.glob("replay-*.json"))
    return [{"name": f.stem} for f in files]


@app.post("/api/replays/save")
async def replay_save(req: Request):
    body = await req.json()
    RUNS_DIR.mkdir(parents=True, exist_ok=True)
    import time as _t
    f = RUNS_DIR / f"replay-{_t.strftime('%Y%m%d-%H%M%S')}.json"
    f.write_text(json.dumps(body, ensure_ascii=False), encoding="utf-8")
    return {"saved": f.name}


@app.get("/api/replays/{name}")
async def replay_get(name: str):
    if not re.fullmatch(r"replay-[a-zA-Z0-9_-]+", name):
        raise HTTPException(404)
    for d in (RUNS_DIR, DATA_DIR / "replays"):
        f = d / f"{name}.json"
        if f.is_file() and not f.is_symlink():
            return JSONResponse(json.loads(f.read_text(encoding="utf-8")))
    raise HTTPException(404)


# ------------------------------------------------------------------ 静态页面
if (WEB_DIST / "index.html").is_file():
    app.mount("/", StaticFiles(directory=WEB_DIST, html=True), name="web")


def free_port(preferred=8848) -> int:
    for p in [preferred] + list(range(8849, 8900)):
        with socket.socket() as s:
            try:
                s.bind(("127.0.0.1", p))
                return p
            except OSError:
                continue
    return 0


def main():
    import uvicorn
    port = free_port()
    url = f"http://127.0.0.1:{port}/"
    print("=" * 56)
    print("  红楼一梦 · 大观园生成式智能体小镇")
    print(f"  浏览器打开：{url}")
    print(f"  模型：{llm.MODEL}   密钥：{'已读取' if llm.CFG['api_key'] else '未找到！请在 .env 中填写 DEEPSEEK_API_KEY'}")
    print("  关闭本窗口即退出")
    print("=" * 56)
    if "--no-browser" not in sys.argv:
        threading.Timer(1.2, lambda: webbrowser.open(url)).start()
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")


if __name__ == "__main__":
    main()
