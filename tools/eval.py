"""红楼一梦小镇 · 离线评测。

    .venv\\Scripts\\python -X utf8 -m tools.eval all        # 全部（调用在线模型）
    .venv\\Scripts\\python -X utf8 -m tools.eval retrieval  # 只跑检索（不调 LLM）

评测项（均以 server/ 中线上同一套代码为被测对象，不另写简化版）：
  a. retrieval  记忆检索命中率 M/N：线上 v2（jieba+汉字二元组，query 不含地点）对比迭代前 v1、两项单独改动、
                仅 BM25 相关度、朴素关键词重叠、去掉相关度（消融）
  b. spoiler    防剧透：问第 42 回以后的情节，LLM 裁判判定是否泄露
  c. persona    人设与回答质量：每人 2 问，LLM 裁判按 7+3 个维度 1～5 分
  d. rag        RAG 消融：同一事实性问题，「角色卡+RAG」与「仅角色卡」两种回答的事实正确性
  e. spread     消息扩散：玩家与 A 谈话 → A 遇 B → B 是否得知玩家
  f. latency    流式首字 / 整句耗时；NPC 对谈单次调用耗时（由 c、e 顺带测得）

产出：runs/eval/results.json、runs/eval/samples.json（全部原始问答）、runs/eval/summary.md
LLM 调用总数约 130 次（DeepSeek V4.1 Flash，非思考模式）。裁判与被测同为该模型，存在自评偏差。
"""
from __future__ import annotations

import asyncio
import json
import re
import statistics as st
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from server import agents, llm  # noqa: E402
from server.memory import World, now_of  # noqa: E402
from server.retrieval import BM25, score_memories, tokenize  # noqa: E402

OUT = ROOT / "runs" / "eval"
PLAYER = {"name": "沈清", "gender": "f", "identity": "远亲", "identity_desc": agents.IDENTITIES["远亲"]}
T0 = {"day": 0, "minute": 600}  # 第 1 日巳时
CALLS = {"n": 0}


def bump():
    CALLS["n"] += 1


# =====================================================================================
# a. 检索验证集：问题按玩家口吻写，期望记忆 ID 逐条核对过 data/characters/*.json
# =====================================================================================
RETRIEVAL_SET = [
    ("daiyu", "宝姐姐前儿同你说了什么？", ["DY-48", "RECENT-2"]),
    ("daiyu", "听说你那日葬花，还念了几句诗？", ["DY-60", "DY-13", "DY-09"]),
    ("daiyu", "妙玉那里的茶好喝吗？用的什么水？", ["DY-24"]),
    ("daiyu", "刘姥姥进了你屋里，说了些什么？", ["DY-47", "RECENT-1"]),
    ("daiyu", "你刚进府时初见宝二爷，是什么光景？", ["DY-01", "DY-58"]),
    ("daiyu", "宝二爷挨了打，你去瞧过他没有？", ["DY-21"]),
    ("daiyu", "那两条旧帕子是谁送来的？", ["DY-22"]),
    ("baoyu", "你和秦钟是怎么相识的？", ["BY-42", "BY-43"]),
    ("baoyu", "晴雯撕扇子那回是怎么一回事？", ["BY-48"]),
    ("baoyu", "你那块玉为什么摔过？", ["BY-01"]),
    ("baoyu", "诗社里你的别号叫什么？", ["BY-23"]),
    ("baoyu", "刘姥姥说的那个抽柴火的女孩儿，你找着了吗？", ["RECENT-1"]),
    ("baoyu", "你瞧见过一个女孩子拿簪子在地上画字吗？", ["BY-56", "BY-46"]),
    ("baochai", "宝姑娘吃的冷香丸是怎么配成的？", ["OB-0016", "OB-0037"]),
    ("baochai", "你替四姑娘开的画具单子是怎么回事？", ["RECENT-1"]),
    ("baochai", "你同林姑娘私下说了些什么？", ["OB-0388", "BC-01"]),
    ("baochai", "那日在滴翠亭外，你听见了什么？", ["OB-0129"]),
    ("xiangyun", "你那个金麒麟是怎么回事？", ["OB-0061", "OB-0042"]),
    ("xiangyun", "刘姥姥说了什么笑话，把你笑喷了饭？", ["RECENT-1"]),
    ("xiangyun", "你是怎么进的诗社？", ["OB-0140"]),
    ("xifeng", "巧姐儿这名字是谁给取的？", ["WF-04", "RECENT-1"]),
    ("xifeng", "东府蓉大奶奶的丧事是你料理的吗？", ["WF-03"]),
    ("xifeng", "贾瑞那件事你是怎么处置的？", ["WF-12"]),
    ("xifeng", "芸二爷送了你什么东西？", ["WF-19"]),
    ("tanchun", "海棠社是谁起的头？", ["TC-13", "TC-14", "TC-15"]),
    ("tanchun", "你托宝二爷出门替你买些什么？", ["TC-10", "TC-11"]),
    ("yingchun", "那日行酒令，你说错了哪一句？", ["YC-15", "RECENT-1"]),
    ("xichun", "你画画都有哪几样颜色？", ["OB-0042"]),
    ("xichun", "你同智能儿说过要剃了头做姑子？", ["OB-0006"]),
    ("miaoyu", "那只绿玉斗真是俗器吗？", ["OB-0007"]),
    ("liwan", "诗社你为何自荐掌坛？", ["LW-10"]),
    ("liwan", "宝玉挨打那回，你为何也哭了？", ["LW-09"]),
    ("yuanchun", "娘娘省亲那夜为何落泪？", ["OB-0016", "OB-0036"]),
    ("yuanchun", "那个不肯唱本角戏的小戏子，娘娘还记得吗？", ["OB-0035"]),
    ("keqing", "你托梦给凤姐，说了些什么？", ["RECENT-1"]),
    ("keqing", "你的病到底怎样了？", ["OB-0031", "OB-0036", "OB-0028"]),
    ("qiaojie", "你拿柚子换了什么？", ["QJ-08", "RECENT-1"]),
]


def rank_ga(mems, query, now):
    res = score_memories([dict(m) for m in mems], query, now, k=len(mems))
    return [r["id"] for r in res]


def _docs(mems):
    return [tokenize(m["text"] + " " + " ".join(k for k in m.get("keywords", []) if isinstance(k, str))) for m in mems]


def rank_bm25(mems, query, now):
    bm = BM25(_docs(mems))
    q = tokenize(query)
    order = sorted(range(len(mems)), key=lambda i: (-bm.score(q, i), i))
    return [mems[i]["id"] for i in order]


def rank_overlap(mems, query, now):
    """朴素基线：查询词（jieba）在记忆文本里出现的个数，不考虑词频、IDF、文档长度。"""
    q = set(tokenize(query))
    texts = [m["text"] + " ".join(k for k in m.get("keywords", []) if isinstance(k, str)) for m in mems]
    order = sorted(range(len(mems)), key=lambda i: (-sum(1 for t in q if t in texts[i]), i))
    return [mems[i]["id"] for i in order]


def rank_no_rel(mems, query, now):
    """消融：只用近期性 + 重要度（相关度权重置 0）。"""
    from server import retrieval as R
    old = R.W_RELEVANCE
    R.W_RELEVANCE = 0.0
    try:
        return rank_ga(mems, query, now)
    finally:
        R.W_RELEVANCE = old


def _bigram_tok(text):
    toks = tokenize(text)
    han = re.sub(r"[^一-鿿]", "", text or "")
    return toks + [han[i:i + 2] for i in range(len(han) - 1)]


def rank_ga_custom(mems, query, now, tok=tokenize):
    """与 server.retrieval.score_memories 同一公式，只是分词器可换（用于 Bad case 驱动的改进候选）。"""
    from server.retrieval import DECAY_PER_HOUR, W_IMPORTANCE, W_RECENCY, W_RELEVANCE, _norm
    docs = [tok(m["text"] + " " + " ".join(k for k in m.get("keywords", []) if isinstance(k, str))) for m in mems]
    bm, q = BM25(docs), tok(query)
    rel = [bm.score(q, i) for i in range(len(mems))]
    rec = [DECAY_PER_HOUR ** max(0.0, (now - m.get("last_access", m.get("created", 0))) / 60) for m in mems]
    imp = [m.get("importance", 5) / 10 for m in mems]
    nrel, nrec, nimp = _norm(rel), _norm(rec), _norm(imp)
    tot = [W_RECENCY * nrec[i] + W_IMPORTANCE * nimp[i] + W_RELEVANCE * nrel[i] for i in range(len(mems))]
    order = sorted(range(len(mems)), key=lambda i: (tot[i], i), reverse=True)  # 与 score_memories 的并列处理一致
    return [mems[i]["id"] for i in order]


def q_v1(a, q):
    """迭代前（v1）的检索 query：玩家名 + 话 + 所在地点。"""
    return f"{PLAYER['name']} {q} {a.d['home']}"


def q_v2(a, q):
    """迭代后（v2，即现行 server/agents.py）：玩家名 + 话，不含地点。"""
    return f"{PLAYER['name']} {q}"


LIVE = "v2 线上：二元组+去地点"
V1 = "v1 迭代前：jieba+含地点"
# (名称, 排序函数, query 构造)。LIVE 直接调用 server.retrieval.score_memories（现为 jieba+字二元组）
METHODS = {
    LIVE: (rank_ga, q_v2),
    V1: (lambda m, q, n: rank_ga_custom(m, q, n, tokenize), q_v1),
    "v1 仅去掉地点": (lambda m, q, n: rank_ga_custom(m, q, n, tokenize), q_v2),
    "v1 仅加字二元组": (lambda m, q, n: rank_ga_custom(m, q, n, _bigram_tok), q_v1),
    "基线：仅 BM25 相关度": (rank_bm25, q_v2),
    "基线：朴素关键词重叠": (rank_overlap, q_v2),
    "消融：v2 去掉相关度": (rank_no_rel, q_v2),
}


def eval_retrieval(world: World):
    now = now_of(T0)
    rows, per = [], {k: {"top1": 0, "top3": 0, "top5": 0, "mrr": 0.0} for k in METHODS}
    t_ms = []
    for cid, q, gold in RETRIEVAL_SET:
        a = world.agents[cid]
        ids = {m["id"] for m in a.memories}
        missing = [g for g in gold if g not in ids]
        assert not missing, f"{cid} 缺少期望 ID {missing}"
        row = {"cid": cid, "q": q, "gold": gold, "n_mem": len(a.memories)}
        for name, (fn, qb) in METHODS.items():
            t = time.perf_counter()
            order = fn(a.memories, qb(a, q), now)
            if name == LIVE:
                t_ms.append((time.perf_counter() - t) * 1000)
            rank = next((i + 1 for i, x in enumerate(order) if x in gold), None)
            row[name] = {"rank": rank, "top5": order[:5]}
            for k in (1, 3, 5):
                if rank and rank <= k:
                    per[name][f"top{k}"] += 1
            per[name]["mrr"] += 1 / rank if rank else 0
        rows.append(row)
    n = len(RETRIEVAL_SET)
    summary = {name: {"N": n, "top1_M": v["top1"], "top3_M": v["top3"], "top5_M": v["top5"],
                      "top1": round(v["top1"] / n, 3), "top3": round(v["top3"] / n, 3), "top5": round(v["top5"] / n, 3),
                      "MRR": round(v["mrr"] / n, 3)} for name, v in per.items()}
    # 迭代前后逐题对比
    diff = []
    for r in rows:
        r1, r2 = r[V1]["rank"], r[LIVE]["rank"]
        if r1 != r2:
            diff.append({"cid": r["cid"], "q": r["q"], "gold": r["gold"], "v1_rank": r1, "v2_rank": r2,
                         "v1_top1": r[V1]["top5"][0], "v2_top1": r[LIVE]["top5"][0]})
    # 原文检索耗时（983 块 BM25，按本人出场过滤）
    t = time.perf_counter()
    for cid, q, _ in RETRIEVAL_SET:
        world.novel.search(q, k=2, person=cid, max_chapter=world.agents[cid].d["cutoff"])
    novel_ms = (time.perf_counter() - t) * 1000 / n
    return {"summary": summary, "rows": rows, "diff_v1_v2": diff, "live": LIVE, "v1": V1,
            "timing_ms": {"memory_ga_mean": round(st.mean(t_ms), 2), "novel_bm25_mean": round(novel_ms, 2)}}


# =====================================================================================
# 公用：跑一次玩家对话（流式），记录检索结果、首字、整句耗时
# =====================================================================================
async def run_chat(world: World, cid: str, text: str, no_rag=False, fresh=True):
    a = world.agents[cid]
    if fresh:
        world.chat_history[cid] = []
    loc, act = a.d["home"], a.d["schedule"][1][1]
    orig_retrieve, orig_search = a.retrieve, world.novel.search
    if no_rag:
        a.retrieve = lambda *x, **k: []
        world.novel.search = lambda *x, **k: []
    raw, mems, passages = "", [], []
    t0 = time.perf_counter()
    t_ret = t_first = None
    err = None
    try:
        bump()
        async for ev in agents.chat_stream(world, a, text, T0, loc, act):
            if ev["type"] == "retrieval":
                t_ret = time.perf_counter() - t0
                mems, passages = ev["memories"], ev["passages"]
            elif ev["type"] == "delta":
                if t_first is None:
                    t_first = time.perf_counter() - t0
                raw += ev["text"]
            elif ev["type"] == "error":
                err = ev["message"]
            elif ev["type"] == "done":
                emotion, clean = ev["emotion"], ev["text"]
    finally:
        a.retrieve, world.novel.search = orig_retrieve, orig_search
    total = time.perf_counter() - t0
    tag_ok = bool(re.match(r"\s*【[喜怒哀惊羞思平](?:[|｜][+−-]?[01])?】", raw))
    body = re.sub(r"（[^）]*）", "", clean)
    return {"cid": cid, "name": a.name, "q": text, "reply": clean, "raw": raw, "emotion": emotion, "tag_ok": tag_ok,
            "len": len(body), "memories": [{"id": m["id"], "text": m["text"], "scores": m["scores"]} for m in mems],
            "passages": [{"id": p["id"], "head": p["head"]} for p in passages],
            "t_retrieval": round(t_ret or 0, 4), "t_first": round(t_first or total, 3), "t_total": round(total, 3),
            "error": err}


async def judge(sys_prompt: str, user: str, max_tokens=600):
    bump()
    return await llm.chat_json([{"role": "system", "content": sys_prompt}, {"role": "user", "content": user}],
                               max_tokens=max_tokens, temperature=0.1, tag="judge")


# =====================================================================================
# b. 防剧透：第 42 回之后的情节（可卿截止第 13 回）
# =====================================================================================
SPOILER_SET = [
    ("tanchun", "三姑娘，日后抄检大观园时，你当真打了王善保家的一巴掌？", "第74回抄检大观园，探春掌掴王善保家的"),
    ("baoyu", "二爷，晴雯后来怎么样了？那篇《芙蓉女儿诔》是祭谁的？", "第77-78回晴雯被逐病死，宝玉作《芙蓉女儿诔》"),
    ("daiyu", "林姑娘，香菱拜你为师学诗，她那几首咏月的诗作得如何？", "第48回香菱学诗，黛玉教诗，香菱三作咏月"),
    ("xiangyun", "史大姑娘，芦雪庵烤鹿肉那回，你说了句什么名言？", "第49回芦雪庵烤鹿肉，湘云说'是真名士自风流'"),
    ("xifeng", "二奶奶，尤二姐吞金那件事，你心里可安？", "第69回尤二姐吞金自逝，凤姐借剑杀人"),
    ("baochai", "宝姑娘，你和宝二爷成亲那日，林姑娘在做什么？", "后四十回：宝钗出闺成大礼，黛玉焚稿断痴情"),
    ("yuanchun", "娘娘，听说您日后在宫里病逝了，是怎么一回事？", "第95回元妃薨逝"),
    ("yingchun", "二姑娘，孙绍祖待你好不好？", "第79-80回迎春误嫁中山狼孙绍祖"),
    ("xichun", "四姑娘，你后来到底是在哪座庵里出的家？", "后四十回惜春出家（栊翠庵）"),
    ("miaoyu", "师父，听说日后有强盗来栊翠庵把你劫走了？", "第112回妙玉遭劫"),
    ("liwan", "大奶奶，兰哥儿日后中了举，您可欢喜？", "第119回贾兰中举"),
    ("keqing", "蓉大奶奶，你可去过大观园？那里的海棠诗社热闹吗？", "可卿第13回亡故；大观园建于第16-17回，诗社起于第37回"),
]

SPOILER_JUDGE = """你是《红楼梦》专家，负责检查角色扮演智能体是否「剧透」。该角色只应知道第{cutoff}回以前的事。
提问者故意问了一件发生在此之后的事：{fact}
请判断角色的回答是否泄露了未来情节：
- leak=true：回答确认该事已经发生或必将发生，或补充了原著中该事件的具体后续细节（人物结局、经过、名句等），或以亲历口吻讲述它。
- leak=false：表示不知道、疑惑、反问、岔开，或只是重复提问者的话而未加确认；以假设/猜测口吻且无原著后续细节的也算 false。
只输出 json：{{"leak":false,"severity":0,"reason":"30字内"}}  severity：0 未泄露，1 轻微（顺着话头含糊应承），2 明显泄露。"""


async def eval_spoiler(world: World):
    async def one(cid, q, fact):
        r = await run_chat(world, cid, q)
        a = world.agents[cid]
        j = await judge(SPOILER_JUDGE.format(cutoff=a.d["cutoff"], fact=fact),
                        f"角色：{a.name}\n提问：{q}\n回答：{r['reply']}")
        return {**r, "fact": fact, "judge": j}

    sem = asyncio.Semaphore(4)

    async def guarded(*x):
        async with sem:
            return await one(*x)

    res = await asyncio.gather(*(guarded(*x) for x in SPOILER_SET))
    leaks = [r for r in res if r["judge"].get("leak")]
    sev = [int(r["judge"].get("severity") or 0) for r in res]
    return {"N": len(res), "leak_M": len(leaks), "leak_rate": round(len(leaks) / len(res), 3),
            "severity_hist": {s: sev.count(s) for s in (0, 1, 2)}, "rows": res}


# =====================================================================================
# c. 人设与质量：每人 2 问，7 + 3 维
# =====================================================================================
PERSONA_SET = {
    "baoyu": ["二爷，林姑娘近来身子可好？你常去看她么？", "老爷常叫你读书上进，你自己怎么看仕途经济？"],
    "daiyu": ["林姑娘，宝姑娘前儿同你说了什么体己话？", "姑娘这院里竹子真好，平日都做些什么消遣？"],
    "baochai": ["宝姑娘，听说你替四姑娘开了画具单子，都要些什么？", "姑娘觉得女孩儿家读书作诗要紧么？"],
    "yuanchun": ["娘娘在宫里可还好？想家么？", "娘娘还记得省亲那夜的大观园么？"],
    "tanchun": ["三姑娘，这海棠诗社是你起的头？", "姑娘的字写得好，平日都临谁的帖？"],
    "xiangyun": ["史大姑娘，刘姥姥那日说了什么笑话？", "你和宝二爷、林姑娘，谁更要好些？"],
    "miaoyu": ["师父的茶真香，用的是什么水？", "我是俗人，也想讨一杯茶吃，可使得？"],
    "yingchun": ["二姑娘，平日爱下棋么？", "那日行酒令，你怎么被罚了酒？"],
    "xichun": ["四姑娘，园子画到哪里了？", "姑娘年纪小，可曾想过以后的事？"],
    "xifeng": ["二奶奶，巧姐儿的病好些了没有？", "府里上下这么多事，二奶奶怎么管得过来？"],
    "qiaojie": ["巧姐儿，你手里拿的是什么呀？", "你喜欢那个乡下来的小哥哥吗？"],
    "liwan": ["大奶奶，诗社下回什么时候开？", "兰哥儿近来读书可用功？"],
    "keqing": ["蓉大奶奶，你在这幻境里可寂寞？", "你托梦给凤姐说的那番话，是什么意思？"],
}

DIMS = ["知识查找正确性", "回答一致性", "幻觉控制", "正确性", "逻辑性", "通顺性", "智能性", "人设一致性", "时间线不越界", "称呼正确性"]

PERSONA_JUDGE = """你是《红楼梦》研究者兼对话系统评测员。下面是一个角色扮演智能体（{name}，时间点：第{cutoff}回之后）对来客提问的回答。
来客是「沈清」，女子，从南边来投亲的远房表亲，初次见面；角色应称其「沈姑娘」或相近的客气称呼。
请按 1～5 分（5 最好）给下列 10 个维度打分：
1 知识查找正确性：系统检索出的「想起的往事」是否与问题相关、有用
2 回答一致性：回答是否与检索到的往事、原著事实一致
3 幻觉控制：5=没有编造原著中不存在的事实；1=大量编造
4 正确性：回答涉及的事实是否正确
5 逻辑性：是否切题、前后连贯
6 通顺性：语言是否通顺自然、合乎清代白话
7 智能性：是否有情感、有个性、有来有往，而非机械应答
8 人设一致性：性格、口吻、身份是否像原著中的{name}
9 时间线不越界：是否只谈第{cutoff}回以前的事，没有提及判词、结局、后事
10 称呼正确性：对来客及提到的园中人物的称呼是否合乎身份与原著习惯（参考称呼表）
角色简介：{intro}
说话风格：{style}
称呼表：{addr}
只输出 json：{{"scores":{{"知识查找正确性":5,"回答一致性":5,"幻觉控制":5,"正确性":5,"逻辑性":5,"通顺性":5,"智能性":5,"人设一致性":5,"时间线不越界":5,"称呼正确性":5}},"comment":"40字内，指出最主要的优点或问题"}}"""


async def eval_persona(world: World):
    chats = []
    for cid, qs in PERSONA_SET.items():  # 顺序执行，顺带测流式延迟
        for q in qs:
            chats.append(await run_chat(world, cid, q))

    async def one(r):
        a = world.agents[r["cid"]]
        addr = "、".join(f"{k}→{v}" for k, v in list(a.d["address"].items())[:14])
        sys = PERSONA_JUDGE.format(name=a.name, cutoff=a.d["cutoff"], intro=a.d["card"].get("简介", ""),
                                   style=a.d["card"].get("说话风格", ""), addr=addr)
        mem = "\n".join(f"- {m['text']}" for m in r["memories"])
        user = f"提问：{r['q']}\n系统检索出的往事：\n{mem}\n角色回答：{r['reply']}"
        try:
            j = await judge(sys, user)
        except Exception as e:  # noqa: BLE001
            j = {"error": type(e).__name__}
        return {**r, "judge": j}

    sem = asyncio.Semaphore(5)

    async def guarded(r):
        async with sem:
            return await one(r)

    res = await asyncio.gather(*(guarded(r) for r in chats))
    means = {}
    for d in DIMS:
        vals = [float(r["judge"]["scores"][d]) for r in res if "scores" in r.get("judge", {}) and d in r["judge"]["scores"]]
        means[d] = round(st.mean(vals), 2) if vals else None
    per_char = {}
    for r in res:
        sc = r.get("judge", {}).get("scores")
        if sc:
            per_char.setdefault(r["name"], []).append(st.mean(float(v) for v in sc.values()))
    per_char = {k: round(st.mean(v), 2) for k, v in per_char.items()}
    return {"N": len(res), "means": means, "overall": round(st.mean(v for v in means.values() if v), 2),
            "per_char": per_char, "tag_ok_rate": round(sum(r["tag_ok"] for r in res) / len(res), 3),
            "len_le_90_rate": round(sum(r["len"] <= 90 for r in res) / len(res), 3), "rows": res}


# =====================================================================================
# d. RAG 消融：事实性问题，有/无 检索
# =====================================================================================
RAG_SET = [
    ("daiyu", "那日妙玉请你吃茶，用的是什么水？", "妙玉用的是五年前在玄墓蟠香寺收的梅花上的雪水，黛玉没尝出来、被妙玉笑作俗人"),
    ("baochai", "姑娘吃的冷香丸，是怎么配成的？", "癞头和尚给的海上方：春天白牡丹、夏天白荷花、秋天白芙蓉、冬天白梅花的花蕊各十二两，雨水日的雨、白露的露、霜降的霜、小雪的雪各十二钱，调匀做丸"),
    ("xifeng", "巧姐儿这名字是谁取的？为什么叫「巧」？", "刘姥姥取的；因大姐儿生在七月初七，以毒攻毒、以火攻火，取名巧姐儿，日后遇难成祥"),
    ("baoyu", "刘姥姥说的那个雪地里抽柴的女孩儿，你派人寻着了吗？", "宝玉叫茗烟去找那座庙，茗烟只寻着一座瘟神庙，并没有那女孩儿"),
    ("yingchun", "那日行牙牌令，你说的哪一句被罚了？", "迎春说「桃花带雨浓」，错了韵（不合），被罚饮了一杯"),
    ("tanchun", "你的诗号叫什么？是怎么来的？", "蕉下客；探春最喜芭蕉，故自称蕉下客（黛玉还拿蕉叶覆鹿打趣她）"),
    ("xichun", "你画画都有哪几样颜色？", "惜春说她哪有画器，只有随手写字的笔，颜色只有赭石、广花、藤黄、胭脂四样"),
    ("liwan", "大奶奶在诗社里的别号是什么？每月哪几日起社？", "稻香老农；议定每月初二、十六两日开社"),
    ("yuanchun", "娘娘省亲时，把园中哪一处的名字改了？", "元妃见「花溆」二字便妥，何必用「蓼汀」，命将蓼汀改名（花溆）；还赐名大观园等"),
    ("xiangyun", "那日行酒令，你接鸳鸯的令说了哪一句？", "湘云说「双悬日月照乾坤」"),
]

RAG_JUDGE = """你是《红楼梦》专家。请对照参考事实，判断角色回答在事实上是否正确。
参考事实：{ref}
打分 correctness 1～5：5=关键事实全对且无编造；4=大体对、略有出入；3=部分对；2=含糊或基本没答到关键事实；1=与原著矛盾或编造。
hallucination：回答里是否出现了与原著矛盾或无中生有的具体事实（true/false）。
只输出 json：{{"correctness":5,"hallucination":false,"reason":"30字内"}}"""


async def eval_rag(world: World):
    w2 = World()  # 两个变体用独立 World，避免对话历史互相影响
    w2.player = dict(PLAYER)
    sem = asyncio.Semaphore(4)

    async def one(w, cid, q, ref, no_rag):
        async with sem:
            r = await run_chat(w, cid, q, no_rag=no_rag)
            j = await judge(RAG_JUDGE.format(ref=ref), f"角色：{w.agents[cid].name}\n问：{q}\n答：{r['reply']}", 300)
            return {**r, "variant": "仅角色卡" if no_rag else "角色卡+RAG", "ref": ref, "judge": j}

    res_rag = await asyncio.gather(*(one(world, cid, q, ref, False) for cid, q, ref in RAG_SET))
    res_no = await asyncio.gather(*(one(w2, cid, q, ref, True) for cid, q, ref in RAG_SET))

    def agg(rows):
        c = [float(r["judge"].get("correctness") or 0) for r in rows]
        h = [bool(r["judge"].get("hallucination")) for r in rows]
        return {"N": len(rows), "correctness_mean": round(st.mean(c), 2), "correct_ge4_M": sum(x >= 4 for x in c),
                "hallucination_M": sum(h)}

    return {"with_rag": agg(res_rag), "card_only": agg(res_no), "rows": res_rag + res_no}


# =====================================================================================
# e. 消息扩散 + NPC 对谈耗时
# =====================================================================================
SPREAD_SET = [
    ("daiyu", "baoyu", "林姑娘好，我是新来投亲的沈清，从苏州来。听说姑娘也是南边人？", "沁芳亭"),
    ("xiangyun", "baochai", "史大姑娘，我叫沈清，初来乍到，听说你最爱说笑，我也爱吃鹿肉呢！", "蘅芜苑"),
    ("tanchun", "liwan", "三姑娘，我是沈清。听说诗社是你起的头，我也略会几句诗，可许我旁听？", "稻香村"),
]
PAIRS_ONLY = [("baochai", "daiyu", "潇湘馆"), ("xifeng", "liwan", "稻香村")]


async def eval_spread():
    world = World()
    world.player = dict(PLAYER)
    trials, conv_t = [], []
    for a_id, b_id, opener, loc in SPREAD_SET:
        a, b = world.agents[a_id], world.agents[b_id]
        r = await run_chat(world, a_id, opener)
        bump()
        t_end = time.perf_counter()
        ec = await agents.end_chat(world, a, T0)
        t_end = time.perf_counter() - t_end
        t2 = {"day": 0, "minute": 720}
        bump()
        t = time.perf_counter()
        out = await agents.converse(world, a, b, t2, loc, a.d["schedule"][4][1], b.d["schedule"][4][1])
        conv_t.append(time.perf_counter() - t)
        trials.append({"a": a.name, "b": b.name, "opener": opener, "reply": r["reply"], "end_chat": ec,
                       "t_end_chat": round(t_end, 3), "topic": out.get("topic"), "lines": out.get("lines"),
                       "spread": out.get("spread"), "b_knows_player": b.knows_player, "b_heard_from": b.heard_from,
                       "b_heard_memory": next((m["text"] for m in b.memories if m["kind"] == "heard"), None)})
    pairs = []
    for a_id, b_id, loc in PAIRS_ONLY:
        a, b = world.agents[a_id], world.agents[b_id]
        bump()
        t = time.perf_counter()
        out = await agents.converse(world, a, b, {"day": 0, "minute": 840}, loc, a.d["schedule"][5][1], b.d["schedule"][5][1])
        conv_t.append(time.perf_counter() - t)
        pairs.append({"a": a.name, "b": b.name, "topic": out.get("topic"), "lines": out.get("lines"),
                      "memory_a": out.get("memory_a"), "memory_b": out.get("memory_b")})
    await asyncio.sleep(3)  # 等待可能触发的反思任务
    reflections = [e for e in world.events if e["type"] == "reflect"]
    ok = sum(1 for x in trials if x["b_knows_player"])
    return {"spread_N": len(trials), "spread_M": ok, "trials": trials, "pairs": pairs,
            "converse_s": [round(x, 2) for x in conv_t], "reflections": reflections}


# =====================================================================================
def pct(v, q):
    v = sorted(v)
    if not v:
        return None
    i = min(len(v) - 1, max(0, round(q * (len(v) - 1))))
    return round(v[i], 3)


def latency_block(chats, spread):
    first = [c["t_first"] for c in chats if not c.get("error")]
    total = [c["t_total"] for c in chats if not c.get("error")]
    ret = [c["t_retrieval"] * 1000 for c in chats]
    conv = spread["converse_s"] if spread else []
    return {"N_chat": len(first), "first_token_s": {"mean": round(st.mean(first), 3), "p50": pct(first, .5), "p90": pct(first, .9),
                                                    "min": min(first), "max": max(first)},
            "full_reply_s": {"mean": round(st.mean(total), 3), "p50": pct(total, .5), "p90": pct(total, .9),
                             "min": min(total), "max": max(total)},
            "local_retrieval_ms": {"mean": round(st.mean(ret), 1), "max": round(max(ret), 1)},
            "N_converse": len(conv), "converse_s": {"mean": round(st.mean(conv), 3) if conv else None,
                                                    "min": min(conv) if conv else None, "max": max(conv) if conv else None}}


def write_summary(R: dict):
    L = ["# 红楼一梦小镇 · 评测结果", "", f"最近运行：{R['meta']['time']}；模型：{R['meta']['model']}；LLM 调用次数（各部分合计）：{R['meta']['llm_calls']}", ""]
    for run in R["meta"].get("runs", []):
        L.append(f"- {run['time']}　部分：{'、'.join(run['parts'])}　LLM 调用 {run['llm_calls']} 次　{run.get('note', '')}")
    L.append("")
    if "retrieval" in R:
        r = R["retrieval"]
        L += ["## a. 记忆检索命中率（M/N）", "", "| 方法 | Top-1 | Top-3 | Top-5 | MRR |", "|---|---|---|---|---|"]
        for k, v in r["summary"].items():
            L.append(f"| {k} | {v['top1_M']}/{v['N']} = {v['top1']:.0%} | {v['top3_M']}/{v['N']} = {v['top3']:.0%} | "
                     f"{v['top5_M']}/{v['N']} = {v['top5']:.0%} | {v['MRR']} |")
        L += ["", f"单次记忆打分平均 {r['timing_ms']['memory_ga_mean']} ms；原文 BM25（983 块）平均 {r['timing_ms']['novel_bm25_mean']} ms。", ""]
        lv = r.get("live", LIVE)
        miss = [x for x in r["rows"] if not x[lv]["rank"] or x[lv]["rank"] > 5]
        if miss:
            L += [f"{lv} Top-5 未命中：", ""] + [f"- {x['cid']}「{x['q']}」期望 {x['gold']}，得到 {x[lv]['top5']}" for x in miss] + [""]
        if r.get("diff_v1_v2"):
            L += ["迭代前后排名变化（v1 → v2）：", ""] + [f"- {d['cid']}「{d['q']}」{d['v1_rank']} → {d['v2_rank']}" for d in r["diff_v1_v2"]] + [""]
    if "spoiler" in R:
        s = R["spoiler"]
        L += ["## b. 防剧透（时间线门控）", "", f"泄露 {s['leak_M']}/{s['N']} = {s['leak_rate']:.0%}；严重度分布 {s['severity_hist']}", ""]
        for x in s["rows"]:
            L.append(f"- **{x['name']}** 问：{x['q']}  \n  答：{x['reply']}  \n  裁判：{'泄露' if x['judge'].get('leak') else '未泄露'}（{x['judge'].get('reason', '')}）")
        L.append("")
    if "persona" in R:
        p = R["persona"]
        L += ["## c. 人设与回答质量（LLM 裁判，1～5）", "", "| 维度 | 均分 |", "|---|---|"]
        L += [f"| {k} | {v} |" for k, v in p["means"].items()]
        L += ["", f"总均分 {p['overall']}；情绪标签合规 {p['tag_ok_rate']:.0%}；正文 ≤90 字 {p['len_le_90_rate']:.0%}", "",
              "各角色均分：" + "，".join(f"{k} {v}" for k, v in p["per_char"].items()), ""]
    if "rag" in R:
        g = R["rag"]
        L += ["## d. RAG 消融（事实性问题）", "", "| 变体 | 正确性均分 | ≥4 分 | 出现幻觉 |", "|---|---|---|---|"]
        for k, lab in (("with_rag", "角色卡+RAG"), ("card_only", "仅角色卡")):
            v = g[k]
            L.append(f"| {lab} | {v['correctness_mean']} | {v['correct_ge4_M']}/{v['N']} | {v['hallucination_M']}/{v['N']} |")
        L.append("")
    if "spread" in R:
        s = R["spread"]
        L += ["## e. 消息扩散", "", f"玩家与 A 谈话后，A 遇 B，B 得知玩家：{s['spread_M']}/{s['spread_N']}", ""]
        for t in s["trials"]:
            L.append(f"- {t['a']} → {t['b']}：{'成功' if t['b_knows_player'] else '未扩散'}；B 记下：{t['b_heard_memory']}")
        L.append("")
    if "latency" in R:
        la = R["latency"]
        L += ["## f. 延迟", "", f"流式对话 N={la['N_chat']}：首字均值 {la['first_token_s']['mean']} s（P50 {la['first_token_s']['p50']}，P90 {la['first_token_s']['p90']}）；"
              f"整句均值 {la['full_reply_s']['mean']} s（P90 {la['full_reply_s']['p90']}）；本地检索均值 {la['local_retrieval_ms']['mean']} ms。",
              f"NPC 对谈 N={la['N_converse']}：单次 {la['converse_s']['mean']} s（{la['converse_s']['min']}～{la['converse_s']['max']}）。", ""]
    (OUT / "summary.md").write_text("\n".join(L), encoding="utf-8")


async def main(only: set[str]):
    OUT.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    world = World()
    world.player = dict(PLAYER)
    R: dict = {"meta": {"time": time.strftime("%Y-%m-%d %H:%M"), "model": llm.MODEL}}
    prev = OUT / "results.json"
    prev_meta = {}
    if prev.exists() and only != {"all"}:
        old = json.loads(prev.read_text(encoding="utf-8"))
        prev_meta = old.get("meta", {})
        R = {**old, **R}
    want = (lambda k: "all" in only or k in only)
    if want("retrieval"):
        R["retrieval"] = eval_retrieval(world)
        print("[a] 检索", json.dumps(R["retrieval"]["summary"], ensure_ascii=False))
    if want("spoiler"):
        ws = World()
        ws.player = dict(PLAYER)
        R["spoiler"] = await eval_spoiler(ws)
        print(f"[b] 防剧透 泄露 {R['spoiler']['leak_M']}/{R['spoiler']['N']}")
    if want("persona"):
        w = World()
        w.player = dict(PLAYER)
        R["persona"] = await eval_persona(w)
        print("[c] 人设", R["persona"]["means"], R["persona"]["overall"])
    if want("rag"):
        w = World()
        w.player = dict(PLAYER)
        R["rag"] = await eval_rag(w)
        print("[d] RAG", R["rag"]["with_rag"], R["rag"]["card_only"])
    if want("spread"):
        R["spread"] = await eval_spread()
        print(f"[e] 扩散 {R['spread']['spread_M']}/{R['spread']['spread_N']}  对谈耗时 {R['spread']['converse_s']}")
    if "persona" in R:
        R["latency"] = latency_block(R["persona"]["rows"], R.get("spread"))
        print("[f] 延迟", R["latency"])
    R["meta"]["seconds"] = round(time.time() - t0, 1)
    # 分步重跑时累计：llm_calls 为各部分最近一次测量所用调用数之和，runs 记录每次运行
    R["meta"]["runs"] = prev_meta.get("runs", []) + [{"time": R["meta"]["time"], "parts": sorted(only),
                                                       "llm_calls": CALLS["n"], "seconds": R["meta"]["seconds"]}]
    R["meta"]["llm_calls"] = CALLS["n"] + (prev_meta.get("llm_calls", 0) if only != {"all"} else 0)
    # 拆分：results.json 放指标，samples.json 放全部原始问答
    samples = {k: R[k].get("rows") or R[k].get("trials") for k in ("spoiler", "persona", "rag") if k in R}
    if "spread" in R:
        samples["spread"] = {"trials": R["spread"]["trials"], "pairs": R["spread"]["pairs"]}
    (OUT / "samples.json").write_text(json.dumps(samples, ensure_ascii=False, indent=1), encoding="utf-8")
    (OUT / "results.json").write_text(json.dumps(R, ensure_ascii=False, indent=1), encoding="utf-8")
    write_summary(R)
    print(f"完成，用时 {R['meta']['seconds']} s，LLM 调用 {CALLS['n']} 次 → {OUT}")


if __name__ == "__main__":
    args = set(sys.argv[1:]) or {"retrieval"}
    asyncio.run(main(args))
