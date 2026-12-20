"""DeepSeek 客户端。仅在服务端读取密钥，不记录模型输入输出。"""
from __future__ import annotations

import json
import os
import re
from pathlib import Path

from openai import AsyncOpenAI

from .paths import ENV_FILE

BASE_URL = "https://api.deepseek.com"
NO_THINK = {"thinking": {"type": "disabled"}}


def _read_env_file(path: Path) -> dict:
    out = {}
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            out[k.strip()] = v.strip().strip('"').strip("'")
    return out


def load_config() -> dict:
    """环境变量优先，其次 项目根目录的 .env。"""
    file_env = _read_env_file(ENV_FILE)
    key = os.getenv("DEEPSEEK_API_KEY") or file_env.get("DEEPSEEK_API_KEY", "")
    model = os.getenv("DEEPSEEK_MODEL") or file_env.get("DEEPSEEK_MODEL", "deepseek-flash")
    return {"api_key": key, "model": model}


CFG = load_config()
MODEL = CFG["model"]

_async: AsyncOpenAI | None = None


def async_client() -> AsyncOpenAI:
    global _async
    if not CFG["api_key"]:
        raise RuntimeError("未配置 DEEPSEEK_API_KEY")
    if _async is None:
        _async = AsyncOpenAI(api_key=CFG["api_key"], base_url=BASE_URL, timeout=90, max_retries=2)
    return _async


def parse_json(text: str) -> dict:
    value = _decode_json(text)
    if not isinstance(value, dict):
        raise ValueError("需要 JSON 对象")
    return value


def _decode_json(text: str):
    text = (text or "").strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", text, re.S)
        if m:
            return json.loads(m.group(0))
        raise


# ---------------------------------------------------------------- 异步模型请求
async def chat_json(messages, max_tokens=1200, temperature=0.9, retries=1, tag="json") -> dict:
    for _ in range(retries + 1):
        try:
            r = await async_client().chat.completions.create(
                model=MODEL, messages=messages, max_tokens=max_tokens, temperature=temperature,
                response_format={"type": "json_object"}, extra_body=NO_THINK,
            )
            out = parse_json(r.choices[0].message.content)
            return out
        except Exception:
            continue
    raise RuntimeError("LLM 调用失败")


async def chat_stream(messages, max_tokens=800, temperature=0.9, tag="stream"):
    """逐段产出文本增量。"""
    stream = await async_client().chat.completions.create(
        model=MODEL, messages=messages, max_tokens=max_tokens, temperature=temperature,
        stream=True, extra_body=NO_THINK,
    )
    async for chunk in stream:
        if not chunk.choices:
            continue
        delta = chunk.choices[0].delta.content or ""
        if delta:
            yield delta
