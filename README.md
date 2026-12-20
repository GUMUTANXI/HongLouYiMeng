# 红楼一梦 · 大观园生成式智能体小镇

深秋，第四十二回刚过。化名走进大观园，找黛玉聊起一桩心事，过几日再见宝玉，看看他是否也听说了这件事。

<p align="center">
  <img src="web/public/portraits/daiyu.png" width="22%" alt="林黛玉接落花">
  <img src="web/public/portraits/baoyu.png" width="22%" alt="贾宝玉赠春枝">
  <img src="web/public/portraits/baochai.png" width="22%" alt="薛宝钗折金桂">
  <img src="web/public/portraits/xiangyun.png" width="22%" alt="史湘云簪花笑">
</p>

金陵十二钗和贾宝玉各有日程、记忆与说话方式。你可以旁听偶遇，赴约，参加海棠诗社，或到太虚幻境寻找元春与可卿。对话时打开「思绪」，可以查看角色想起的往事、原文片段和检索得分。

## 在本机运行

准备 Python 3.12、Node.js 22.12 或更新的 LTS 版本和 npm。在仓库根目录打开终端。第一次启动需要联网安装依赖。

**Windows PowerShell**

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd --prefix web ci
npm.cmd --prefix web run build
.\.venv\Scripts\python.exe -X utf8 -m server.app
```

**macOS / Linux**

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm --prefix web ci
npm --prefix web run build
.venv/bin/python -m server.app
```

浏览器自动打开 [本地页面](http://127.0.0.1:8848/)。端口被占用时以终端打印的地址为准。按 Ctrl+C 退出。只修改前端时，可另开终端运行 `npm --prefix web run dev`，开发代理指向本机 8848 端口。

### 选择是否启用模型

- **直接游园**。没有密钥也可查看人物、场景、日程和原著记忆。部分对话会显示预设回应，作诗和实时生成需要在线模型。
- **生成式互动**。将根目录的 `.env.example` 复制为 `.env`，填写自己的 `DEEPSEEK_API_KEY`，按账户可用模型设置 `DEEPSEEK_MODEL`，重启后端。也可以直接设置同名环境变量，环境变量优先。
- **费用和隐私**。启用后，入园时的计划、人物偶遇、对话、反思、诗社等都可能自动调用 DeepSeek 并产生费用。请求会包含角色设定、检索片段、玩家化名及相关对话。请使用虚构身份，避免输入个人信息或密钥。

### 操作

| 操作 | 按键或入口 |
| --- | --- |
| 行走、快走 | WASD 或方向键，按住 Shift 快走 |
| 旋转、缩放 | 按住鼠标右键拖动，滚轮缩放 |
| 找人、交谈 | 点击左侧头像，靠近后按 E |
| 追踪消息 | 在红线谱查看关系和传话，在记忆簿查看人物记下的事件 |
| 保存一局 | 点「录」将本局事件保存在本机 `runs/`，下次从标题页查看回放 |

## Agent 如何工作

1. `server/memory.py` 从 `data/` 加载世界设定、13 份角色卡和 271 条初始记忆。秦可卿的原著知识截至第 13 回，其余角色截至第 42 回。
2. `server/retrieval.py` 使用 jieba、汉字二元组和 BM25。记忆按近期性、重要度、相关度分别归一化，以 1、1、2 加权。原文索引包含前 42 回的 983 个片段，支持按出场人物和章回过滤。
3. `server/agents.py` 组织人物设定、称呼、记忆和原文，流式返回对话。交谈结束后更新印象、好感和约定。人物相遇时，近期见闻可能转化为另一人的转述记忆。
4. `web/src/sim/` 驱动时间、寻路、人物调度和回放。`web/src/world/` 与 `web/src/chars/` 用 Three.js 构建园林和人物。立绘、像素图与分层笔迹见 `web/public/portraits/`。

章回过滤只限定本地检索材料。在线模型仍可能误述情节或提前提及后文。

## 测试

在已激活的 Python 虚拟环境中执行下列命令，两项都无需密钥。

```sh
python -m unittest discover -s tests -v
python -m tools.eval retrieval
```

随库 37 道检索题的本地结果为首条命中 32 道、前三条命中 35 道。此处只测记忆检索。完整评测 `python -m tools.eval all` 和交互示例 `python -m tools.test_agents` 会请求在线模型。完整评测可能调用约 130 次，并在 `runs/eval/` 写入问答和指标。

## 本地数据边界

服务默认监听 `127.0.0.1`，使用单个共享世界，未提供多用户身份隔离。请勿将端口暴露到公网。重启会重置内存中的游戏状态。后端不会自动保存模型请求和回复。手动回放与评测文件可能含对话内容，请勿随项目分发。

## 许可与致谢

项目代码采用 [MIT 许可](LICENSE)。仓库附带的生成式立绘、像素图、笔迹和整理后的角色数据按同一许可提供可授权的部分。《红楼梦》原文及判词保留其原有权利状态。依赖包各自遵循其许可，第三方改编代码见 [许可声明](THIRD_PARTY_NOTICES.md)。

记忆流与反思机制参考 [Generative Agents: Interactive Simulacra of Human Behavior](https://arxiv.org/abs/2304.03442)。
