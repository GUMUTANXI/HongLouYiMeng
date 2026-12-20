<p align="center">
  <a href="https://raw.githubusercontent.com/GUMUTANXI/HongLouYiMeng/main/media/trailer.mp4"><img src="media/cover.jpg" width="100%" alt="红楼一梦 · 这一回，你也在书里。点击打开宣传片。"></a>
</p>

<p align="center">
  <a href="https://raw.githubusercontent.com/GUMUTANXI/HongLouYiMeng/main/media/trailer.mp4"><strong>▶ 观看宣传片 · 69 秒</strong></a>　｜　<a href="https://github.com/GUMUTANXI/HongLouYiMeng/releases/download/v1.0.0/trailer.mp4">下载 4K 60fps 原片</a>　｜　<a href="#start">本机运行</a>　｜　<a href="#architecture">项目架构</a>　｜　<a href="#agents">Agent 工作流程</a>　｜　<a href="#evaluation">检索评测</a>
</p>

# 红楼一梦 · 大观园生成式智能体小镇

> 林姑娘，申时去沁芳亭吃茶可好？

第四十二回刚过，正是深秋。你带着姑苏的碧螺春入园，约黛玉吃茶。几个时辰后，你赶到沁芳亭。她还记得这场约定吗？倘若她在路上遇见李纨，赴约的会不会多一个人？

宣传片把一场茶约画成了立体书、花笺和时辰盘，配乐为《花信》。在游戏里，你来决定第一句话，之后的故事由人物之间的相遇和记忆接着写。

| 俯瞰沁芳亭 | 在藕香榭问惜春画到了哪里 |
| :---: | :---: |
| ![大观园中的沁芳亭与水系](media/garden.jpg) | ![惜春的回答与本轮检索到的记忆](media/dialog.jpg) |

**13 位角色 · 271 条初始记忆 · 983 个原文片段**。每个人按自己的日程起居，有自己的称呼、口吻和往事。打开对话框的「忆」，可以看到这一句回答用到了哪些记忆。

<details>
<summary>展开人物画册 · 原版与像素立绘</summary>

<p align="center">
  <img src="web/public/portraits/daiyu.png" width="23%" alt="林黛玉">
  <img src="web/public/portraits/baoyu.png" width="23%" alt="贾宝玉">
  <img src="web/public/portraits/baochai.png" width="23%" alt="薛宝钗">
  <img src="web/public/portraits/xiangyun.png" width="23%" alt="史湘云">
</p>
<p align="center">
  <img src="web/public/portraits/pixel/daiyu.png" width="23%" alt="林黛玉像素立绘">
  <img src="web/public/portraits/pixel/baoyu.png" width="23%" alt="贾宝玉像素立绘">
  <img src="web/public/portraits/pixel/baochai.png" width="23%" alt="薛宝钗像素立绘">
  <img src="web/public/portraits/pixel/xiangyun.png" width="23%" alt="史湘云像素立绘">
</p>

在标题页选择人物和画风，点「查看像素立绘过程」可逐层回看起形、勾线与点染。

</details>

<a id="start"></a>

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

<a id="architecture"></a>

## 项目架构

![玩家、场景调度、十三个智能体、知识库与模型的数据流](media/architecture.png)

| 从哪里开始读 | 代码入口 | 负责什么 |
| --- | --- | --- |
| 为什么两个人会相遇 | [场景调度](web/src/sim/director.js) · [人物行为](web/src/sim/npc.js) | 时辰、日程、距离和对话时机 |
| 为什么她记得这件事 | [记忆流](server/memory.py) · [检索](server/retrieval.py) | 章回过滤、记忆去重、BM25 与打分 |
| 为什么她这样回答 | [Agent](server/agents.py) · [模型客户端](server/llm.py) | 角色口吻、称呼、上下文、流式回复和谈话总结 |
| 怎样让人物在园中走动 | [园林](web/src/world/) · [人物](web/src/chars/) | Three.js 建模、动作、光照与昼夜变化 |

<details>
<summary>知识库如何构建 · 13 人的记忆分布</summary>

![清洗流程和各人物的初始记忆数量](media/corpus.png)

运行时只读取 [角色卡](data/characters/)、[原文片段](data/novel_chunks.json) 和 [世界设定](data/world.json)。图中左侧为整理阶段的输入。仓库只提供最终清洗版本。秦可卿的原著知识截至第 13 回，其余角色截至第 42 回。

</details>

<a id="agents"></a>

## Agent 如何记住一次相遇

![以探春为例，从感知、检索、组织提示到记忆写回、反思与计划](media/agent.png)

**开口前**，角色用玩家化名和当前话语检索个人记忆。jieba 分词与汉字二元组共同参与 BM25 匹配。近期性、重要度、相关度分别归一化，按 1、1、2 加权。最近两天的玩家对话另有加分。前五条记忆和至多两个相关原文片段进入本轮提示。

**告辞时**，角色总结这段谈话，更新印象与好感，记下双方约定的时辰和地点。一次对话里已经逐句计算过的好感，不会在结束时再加一遍。

**分开后**，角色偶遇时可能聊起近三日听来的消息。另一人第一次听说你时，会把这段转述记进自己的记忆簿。打开红线谱，可以追踪消息从谁传给了谁。

![玩家从建角入园到被记住和被谈论的过程](media/interaction.png)

章回过滤只限定本地检索材料。在线模型仍可能误述情节或提前提及后文。

<a id="evaluation"></a>

## 检索评测与测试

在已激活的 Python 虚拟环境中执行下列命令，两项都无需密钥。

```sh
python -m unittest discover -s tests -v
python -m tools.eval retrieval
```

在随库 37 道检索题上，两种配置的命中次数如下。

| 配置 | Top 1 | Top 3 | Top 5 |
| --- | ---: | ---: | ---: |
| jieba，查询含地点 | 24 / 37 | 34 / 37 | 34 / 37 |
| 加汉字二元组，查询去掉地点 | **32 / 37** | **35 / 37** | **35 / 37** |

以上只测记忆检索。完整评测 `python -m tools.eval all` 和交互示例 `python -m tools.test_agents` 会请求在线模型。完整评测可能调用约 130 次，并在 `runs/eval/` 写入问答和指标。

## 本地数据边界

服务默认监听 `127.0.0.1`，使用单个共享世界，未提供多用户身份隔离。请勿将端口暴露到公网。重启会重置内存中的游戏状态。后端不会自动保存模型请求和回复。手动回放与评测文件可能含对话内容，请勿随项目分发。

## 许可与致谢

项目代码采用 [MIT 许可](LICENSE)。仓库附带的生成式立绘、像素图、笔迹和整理后的角色数据按同一许可提供可授权的部分。《红楼梦》原文及判词保留其原有权利状态。依赖包各自遵循其许可，第三方改编代码见 [许可声明](THIRD_PARTY_NOTICES.md)。

记忆流与反思机制参考 [Generative Agents: Interactive Simulacra of Human Behavior](https://arxiv.org/abs/2304.03442)。
