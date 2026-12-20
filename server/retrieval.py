"""本地检索：jieba 分词 + BM25。

DeepSeek 没有 embedding 接口，所以检索全部在本地完成：
- 记忆检索：Generative Agents 的三因子打分  score = w_r·近期性 + w_i·重要度 + w_rel·相关度（各自 min-max 归一化）
- 原文检索：前 42 回原文切块的 BM25，可按「本人出场」过滤
每条结果都带上分项得分，前端「思绪」面板直接可视化。
"""
from __future__ import annotations

import math
import re
from collections import Counter

import jieba

jieba.setLogLevel(60)

STOP = set("的了是我你他她它也在和就都而及与着啊呢吗吧这那有不人说道笑么么个里上下来去又还只把被给向对从一些"
           "，。！？、；：“”‘’（）《》…—\n\t ")

W_RECENCY, W_IMPORTANCE, W_RELEVANCE = 1.0, 1.0, 2.0
DECAY_PER_HOUR = 0.995  # 与 Generative Agents 相同


def add_words(words):
    for w in words:
        if w and len(w) >= 2:
            jieba.add_word(w, freq=20000)


def tokenize(text: str) -> list[str]:
    return [t for t in jieba.lcut_for_search(text or "") if t.strip() and t not in STOP]


def tokenize_bi(text: str) -> list[str]:
    """jieba 词 + 汉字二元组。评测（tools/eval.py）显示：记忆检索 Top-1 由 65% 提升到 86%（配合查询去掉地点）。
    二元组能兜住 jieba 切不准的古典人名、物名（如「巧姐儿」「绿玉斗」）。"""
    han = re.sub(r"[^一-鿿]", "", text or "")
    return tokenize(text) + [han[i:i + 2] for i in range(len(han) - 1)]


class BM25:
    def __init__(self, docs_tokens: list[list[str]], k1=1.5, b=0.75):
        self.k1, self.b = k1, b
        self.docs = docs_tokens
        self.tf = [Counter(d) for d in docs_tokens]
        self.dl = [len(d) or 1 for d in docs_tokens]
        self.avgdl = sum(self.dl) / max(len(self.dl), 1)
        df = Counter()
        for d in docs_tokens:
            df.update(set(d))
        n = len(docs_tokens)
        self.idf = {t: math.log(1 + (n - f + 0.5) / (f + 0.5)) for t, f in df.items()}

    def score(self, query: list[str], idx: int) -> float:
        tf, dl, s = self.tf[idx], self.dl[idx], 0.0
        for t in query:
            if t not in tf:
                continue
            f = tf[t]
            s += self.idf.get(t, 0) * f * (self.k1 + 1) / (f + self.k1 * (1 - self.b + self.b * dl / self.avgdl))
        return s


def _norm(vals: list[float]) -> list[float]:
    if not vals:
        return []
    lo, hi = min(vals), max(vals)
    if hi - lo < 1e-9:
        return [0.5 for _ in vals]
    return [(v - lo) / (hi - lo) for v in vals]


def score_memories(memories: list[dict], query: str, now_min: float, k: int = 5, boost_ids: set | None = None):
    """memories: 每条需有 text/keywords/importance/created/last_access；返回带分项得分的前 k 条。"""
    if not memories:
        return []
    q = tokenize_bi(query)
    for m in memories:
        if "_tok" not in m:
            m["_tok"] = tokenize_bi(m["text"] + " " + " ".join(m.get("keywords", [])))
    docs = [m["_tok"] for m in memories]
    bm = BM25(docs)
    rel = [bm.score(q, i) for i in range(len(memories))]
    rec = [DECAY_PER_HOUR ** max(0.0, (now_min - m.get("last_access", m.get("created", 0))) / 60) for m in memories]
    imp = [m.get("importance", 5) / 10 for m in memories]
    nrel, nrec, nimp = _norm(rel), _norm(rec), _norm(imp)
    out = []
    for i, m in enumerate(memories):
        total = W_RECENCY * nrec[i] + W_IMPORTANCE * nimp[i] + W_RELEVANCE * nrel[i]
        if boost_ids and m["id"] in boost_ids:
            total += 1.0
        out.append((total, i))
    out.sort(reverse=True)
    res = []
    for total, i in out[:k]:
        m = memories[i]
        m["last_access"] = now_min
        res.append({
            "id": m["id"], "text": m["text"], "kind": m.get("kind", "seed"), "chapter": m.get("chapter"),
            "source": m.get("source"),
            "scores": {"近期": round(nrec[i], 3), "重要": round(nimp[i], 3), "相关": round(nrel[i], 3),
                       "总分": round(total, 3)},
        })
    return res


class NovelIndex:
    def __init__(self, chunks: list[dict]):
        self.chunks = chunks
        self.bm = BM25([tokenize(c["text"]) for c in chunks])

    def search(self, query: str, k: int = 2, person: str | None = None, max_chapter: int = 42):
        q = tokenize(query)
        cands = [i for i, c in enumerate(self.chunks)
                 if c["chapter"] <= max_chapter and (person is None or person in c["people"])]
        scored = sorted(((self.bm.score(q, i), i) for i in cands), reverse=True)[:k]
        hi = scored[0][0] if scored else 1
        return [{"id": self.chunks[i]["id"], "chapter": self.chunks[i]["chapter"], "head": self.chunks[i]["head"],
                 "text": self.chunks[i]["text"], "score": round(s / hi, 3) if hi else 0}
                for s, i in scored if s > 0]
