"""本地测试，替换所有可能触发计费的模型调用。"""
import copy
import unittest
from unittest.mock import patch

from fastapi import HTTPException

from server import agents, app, llm
from server.memory import Agent


class ReleaseTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.world = copy.deepcopy(app.WORLD)
        self.a = self.world.agents["daiyu"]
        self.world.player["name"] = "云客"

    def test_corpus(self):
        self.assertEqual(len(self.world.agents), 13)
        self.assertEqual(len(self.world.novel.chunks), 983)
        self.assertEqual(sum(len(a.memories) for a in self.world.agents.values()), 271)
        for a in self.world.agents.values():
            self.assertTrue(all((m["chapter"] or 0) <= a.d["cutoff"] for m in a.memories))
        self.assertEqual(self.world.agents["keqing"].d["cutoff"], 13)

    def test_chapter_filter(self):
        data = dict(self.a.d, memories=[{"id": "future", "chapter": 43}])
        self.assertFalse(Agent(data, 42).memories)
        self.assertTrue(all(m["chapter"] <= 13 for m in self.world.novel.search("宝玉", max_chapter=13)))

    def test_no_key(self):
        with patch.dict(llm.CFG, api_key=""):
            with self.assertRaises(RuntimeError):
                llm.async_client()

    async def test_stream_error_is_private(self):
        async def fail(*args, **kwargs):
            raise RuntimeError("private-diagnostic")
            yield

        with patch.object(llm, "chat_stream", fail):
            events = [e async for e in agents.chat_stream(self.world, self.a, "你好", {}, "", "")]
        self.assertIn("error", [e["type"] for e in events])
        self.assertNotIn("private-diagnostic", repr(events))

    async def test_affinity_memory_and_appointment(self):
        async def reply(*args, **kwargs):
            yield "【喜|+1】"
            yield "请坐。"

        with patch.object(llm, "chat_stream", reply):
            events = [e async for e in agents.chat_stream(self.world, self.a, "你好", {}, "", "")]
        self.assertEqual(events[-1]["affinity"], 1)
        result = {"importance": 88, "affinity": 3, "appointment": {"location": "潇湘馆"}}
        with patch.object(llm, "chat_json", return_value=result):
            end = await agents.end_chat(self.world, self.a, {})
        self.assertEqual(end["affinity"], 1)
        self.assertIsNone(end["appointment"])
        self.assertEqual(self.a.memories[-1]["importance"], 10)
        self.assertIn("云客", self.a.memories[-1]["text"])

    async def test_replay_name(self):
        with self.assertRaises(HTTPException) as err:
            await app.replay_get("world")
        self.assertEqual(err.exception.status_code, 404)

    async def test_conversation_fallback(self):
        b = self.world.agents["baoyu"]
        with patch.object(llm, "chat_json", return_value={"lines": [None]}):
            out = await agents.converse(self.world, self.a, b, {}, "沁芳亭", "", "")
        self.assertEqual(out["topic"], "寒暄")
        self.assertEqual(b.memories[-1]["kind"], "obs")
