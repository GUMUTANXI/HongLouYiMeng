"""世界状态与记忆流（Generative Agents 的 memory stream 简化版）。

记忆种类 kind：
  seed    原著记忆（按角色的章回上限过滤）
  recent  开局「近日」记忆
  obs     运行时观察：NPC 之间相遇交谈后记下的事
  chat    与玩家谈话后记下的事
  heard   从旁人那里听说的关于玩家的事（消息扩散）
  reflect 反思得来的感悟
游戏时间统一用「分钟」：day*1440 + minute。
"""
from __future__ import annotations

import json
import time
from pathlib import Path

from .paths import DATA_DIR
from .retrieval import NovelIndex, add_words, score_memories

SHICHEN_ORDER = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"]
DAYS_PER_CHAPTER = 3


def shichen_of(minute: float) -> str:
    m = int(minute) % 1440
    return SHICHEN_ORDER[((m + 60) // 120) % 12]


def now_of(t: dict | None) -> float:
    t = t or {}
    return float(t.get("day", 0)) * 1440 + float(t.get("minute", 300))


def time_label(t: dict | None) -> str:
    t = t or {}
    return f"第{int(t.get('day', 0)) + 1}日{shichen_of(t.get('minute', 300))}时"


class Agent:
    def __init__(self, data: dict, chapter: int):
        self.d = data
        self.id = data["id"]
        self.name = data["name"]
        self.short = data["short"]
        self.memories: list[dict] = []
        cutoff = min(chapter, data["cutoff"])
        for m in data["memories"]:
            if (m.get("chapter") or 0) > cutoff:
                continue
            created = -((chapter - (m.get("chapter") or chapter)) * DAYS_PER_CHAPTER + 1) * 1440
            if m["id"].startswith("RECENT"):
                created = -600
            self.memories.append({**m, "kind": "recent" if m["id"].startswith("RECENT") else "seed",
                                  "created": created, "last_access": created})
        self.affinity = 0           # 对玩家的好感 -10..10
        self.met_player = 0         # 与玩家交谈次数
        self.impression = ""
        self.knows_player = False
        self.heard_from: str | None = None
        self.importance_acc = 0
        self.turn_tagged = False    # 本次谈话里模型是否逐句标了好感变化
        self.plan = ""
        self.thought = ""
        self.appointment: dict | None = None
        self._seq = 0

    # ------------------------------------------------------------
    def add_memory(self, text: str, kind: str, importance: int, now: float, keywords=None, about=None) -> dict:
        def grams(s):
            s = "".join(ch for ch in s if "一" <= ch <= "鿿")
            return {s[i:i + 2] for i in range(len(s) - 1)}
        g = grams(text)
        for m in reversed(self.memories[-12:]):
            if m["kind"] == kind and g:
                h = grams(m["text"])
                if h and len(g & h) / len(g | h) > 0.55:   # 近似重复：刷新而不新增
                    m["last_access"] = now
                    m["importance"] = max(m["importance"], int(importance))
                    return m
        self._seq += 1
        m = {"id": f"{kind.upper()}-{self._seq:03d}", "text": text, "kind": kind, "importance": int(importance),
             "keywords": keywords or [], "about": about or [], "created": now, "last_access": now,
             "chapter": None, "source": {"text": "（小镇中发生）"}}
        self.memories.append(m)
        self.importance_acc += int(importance)
        return m

    def retrieve(self, query: str, now: float, k: int = 5, boost_kinds=()):
        boost = {m["id"] for m in self.memories if m["kind"] in boost_kinds and now - m["created"] < 1440 * 2}
        return score_memories(self.memories, query, now, k=k, boost_ids=boost)

    def recent_news(self, now: float, player_name: str, limit=2):
        """最近得知的关于玩家的事（供 NPC 转述）。"""
        news = [m for m in self.memories if m["kind"] in ("chat", "heard") and player_name in m["text"]
                and now - m["created"] < 1440 * 3]
        return news[-limit:]

    def addr(self, other_name: str, fallback: str | None = None) -> str:
        return self.d["address"].get(other_name) or fallback or other_name

    def summary(self) -> dict:
        return {"id": self.id, "affinity": self.affinity, "met": self.met_player, "impression": self.impression,
                "knows_player": self.knows_player, "heard_from": self.heard_from, "plan": self.plan,
                "thought": self.thought, "mem_count": len(self.memories), "appointment": self.appointment}


class World:
    def __init__(self):
        self.world = json.loads((DATA_DIR / "world.json").read_text(encoding="utf-8"))
        self.chapter = self.world["chapter"]
        self.agents: dict[str, Agent] = {}
        for c in self.world["characters"]:
            data = json.loads((DATA_DIR / "characters" / f"{c['id']}.json").read_text(encoding="utf-8"))
            self.agents[c["id"]] = Agent(data, self.chapter)
        self.by_name = {a.name: a for a in self.agents.values()}
        words = list(self.world["locations"].keys())
        for a in self.agents.values():
            words += a.d["aliases"]
            for m in a.d["memories"]:
                words += [k for k in m.get("keywords", []) if isinstance(k, str)]
        add_words(words)
        chunks = json.loads((DATA_DIR / "novel_chunks.json").read_text(encoding="utf-8"))
        self.novel = NovelIndex(chunks)
        self.player: dict = {"name": "", "gender": "f", "identity": "远亲", "identity_desc": ""}
        self.chat_history: dict[str, list[dict]] = {}
        self.gossip: list[dict] = []   # 消息扩散的边：{from,to,text,time}
        self.events: list[dict] = []   # 推给前端的异步事件（反思等）
        self.day_log: list[str] = []   # 当日大事，用于每日回目
        self.relations: dict[str, int] = {}  # "a>b" -> 好感变化累计
        self.started = time.time()

    def push_event(self, ev: dict):
        ev["seq"] = len(self.events) + 1
        self.events.append(ev)

    def state(self) -> dict:
        return {"player": self.player, "agents": [a.summary() for a in self.agents.values()],
                "gossip": self.gossip[-60:], "relations": self.relations}
