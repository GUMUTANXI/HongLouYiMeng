"""命令行验证：检索命中、玩家对话、NPC 对谈、消息扩散、诗社、回目。

    .venv\\Scripts\\python -X utf8 -m tools.test_agents
"""
import asyncio
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from server import agents  # noqa: E402
from server.memory import World  # noqa: E402


async def chat(world, cid, text, t, loc, act):
    a = world.agents[cid]
    out = ""
    async for ev in agents.chat_stream(world, a, text, t, loc, act):
        if ev["type"] == "retrieval":
            print("  [检索记忆]", [(m["id"], m["scores"]["总分"]) for m in ev["memories"]])
            print("  [检索原文]", [p["id"] for p in ev["passages"]])
        elif ev["type"] == "done":
            out = f"【{ev['emotion']}】{ev['text']}"
    print(f"  {a.short}：{out}")


async def main():
    t0 = time.time()
    world = World()
    print(f"世界载入 {time.time() - t0:.1f}s；13 人记忆数：", {a.short: len(a.memories) for a in world.agents.values()})
    t = {"day": 0, "minute": 600}
    world.player = {"name": "沈清", "gender": "f", "identity": "远亲", "identity_desc": agents.IDENTITIES["远亲"]}

    print("\n=== 1. 玩家问黛玉第42回的事（应命中 DY-48 / RECENT）")
    await chat(world, "daiyu", "林姑娘，听说前儿宝姑娘私下同你说了些什么，可是为了行酒令的事？", t, "潇湘馆", "翻书写字")
    await chat(world, "daiyu", "我是新来投亲的，住在园里客房。姑娘若不嫌弃，申时我们在沁芳亭看水可好？", t, "潇湘馆", "翻书写字")
    r = await agents.end_chat(world, world.agents["daiyu"], t)
    print("  [谈后记忆]", r)

    print("\n=== 2. 防剧透：问妙玉后事")
    await chat(world, "miaoyu", "师父可知道日后贾府会如何？", t, "栊翠庵", "烹茶")

    print("\n=== 3. 黛玉遇宝玉（应把沈清的事转述给宝玉）")
    t2 = {"day": 0, "minute": 800}
    out = await agents.converse(world, world.agents["daiyu"], world.agents["baoyu"], t2, "沁芳亭", "看流水", "闲逛看落叶")
    for l in out["lines"]:
        print(f"  {'黛玉' if l['who'] == 'A' else '宝玉'}【{l['emotion']}】{l['text']}")
    print("  [话题]", out.get("topic"), " [扩散]", out["spread"])
    print("  宝玉知道玩家吗？", world.agents["baoyu"].knows_player, "听谁说：", world.agents["baoyu"].heard_from)

    print("\n=== 4. 宝钗遇湘云")
    out = await agents.converse(world, world.agents["baochai"], world.agents["xiangyun"], t2, "蘅芜苑", "做针线", "说笑")
    for l in out["lines"]:
        print(f"  {'宝钗' if l['who'] == 'A' else '湘云'}【{l['emotion']}】{l['text']}")

    print("\n=== 5. 每日打算 / 回目")
    plans = await agents.plan_day(world, {"day": 1, "minute": 300})
    print("  ", {k: v for k, v in list(plans.items())[:4]})
    world.day_log += ["沈清与黛玉谈话", "黛玉与宝玉在沁芳亭说起新来的远亲", "宝钗与湘云在蘅芜苑做针线"]
    print("  回目：", await agents.huimu(world, 0))

    print("\n=== 6. 诗社")
    st = await agents.poetry_start(world, ["liwan", "daiyu", "baochai", "baoyu", "xiangyun"], t2)
    print("  ", st)
    poems = await agents.poetry_compose(world, ["daiyu", "baoyu"], st["title"], st["rhyme"])
    for p in poems:
        print(f"  [{p['cid']}]", p.get("poem", "").replace("\n", " / "), "——", p.get("note"))
    print(f"\n总耗时 {time.time() - t0:.1f}s")


if __name__ == "__main__":
    asyncio.run(main())
