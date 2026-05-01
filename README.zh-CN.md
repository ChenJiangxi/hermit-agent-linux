<div align="center">

<img src="assets/logo.png" width="200" alt="Hermit Agent logo"/>

# Hermit Agent · 寄居蟹 Agent

**[voidborne-d/hermit-agent](https://github.com/voidborne-d/hermit-agent) 的 Linux fork，砍掉浏览器和图像处理层，剪裁成 research-agent 形态。Anthropic 封锁了第三方订阅，所以只好做一只寄居蟹把 agent 寄居在 Claude Code 上。融合 Claude Code 和 Hermas Agent 的设计，调度层重写到 `systemd --user` 上。**

[English](README.md) · [中文](README.zh-CN.md)

[![npm](https://img.shields.io/npm/v/create-hermit-agent?style=flat-square)](https://www.npmjs.com/package/create-hermit-agent)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](LICENSE)
[![Node 18+](https://img.shields.io/badge/node-18%2B-green?style=flat-square)](https://nodejs.org)
[![Linux](https://img.shields.io/badge/platform-Linux-blue?style=flat-square)](https://www.kernel.org/)
[![Claude Code](https://img.shields.io/badge/Claude_Code-required-orange?style=flat-square)](https://docs.claude.com/claude-code)

</div>

---

## 设计来源

这个 Linux fork 砍掉了浏览器和图像处理层，把调度层从 `launchd` 重写到 `systemd --user`。剩下的核心来自两个地方：

| 借鉴自 | 带来了什么 |
|---|---|
| **[Claude Code](https://docs.claude.com/claude-code)** | 壳本体。每个 agent 字面意义上就跑在 `claude --dangerously-skip-permissions` 里。Plugin、MCP、Tool、Hook 全部原生复用，什么都不重实现。 |
| **Hermas Agent** | 自主进化模式和记忆模块设计。`SOUL.md` + `MEMORY.md` + 每日 `memory/YYYY-MM-DD.md` 日志 + 做梦式知识固化，全都继承自它。 |

---

## 30 秒上手

```bash
# 前置：Claude Code 已装并登录，Node 18+，sudo apt install tmux jq，bun 已装
# 服务器一次性配置：loginctl enable-linger $USER  （让 systemd-user timer 登出后还能跑）
npx create-hermit-agent
cd asst && ./start.sh
```

打开 Telegram，DM 你刚在 @BotFather 注册的 bot。第一条 DM 会触发自我介绍——之后 agent 就不再骚扰你了。

> **你：** 下午 3 点提醒我给妈妈打电话  
> **asst：** 已安排，3 点 ping 你。

---

## 功能一览

| 能力 | 细节 |
|---|---|
| **人设** | 每次启动都会读 `SOUL / IDENTITY / USER / AGENTS / TOOLS / MEMORY.md`。改文件即改 agent。 |
| **长期记忆** | 每日日志写到 `memory/YYYY-MM-DD.md`，长期策展在 `MEMORY.md`，重启跨越不丢。 |
| **Telegram I/O** | 走 `@claude-plugins-official/telegram` 原生 reply / react / edit / 下载附件。群聊礼仪内置。想触发内部命令直接说人话——「压缩上下文」/「换 opus」/「重启」/「查状态」——agent 自己路由到对应 Claude Code 命令。不用 sigil 前缀。 |
| **Lifecycle** | `start.sh` + `restart.sh` 把 agent 包在命名的 `tmux` session 里。Context 跨 100k / 200k / … / 950k 阈值、以及工具调用密集时主动 push 告警。 |
| **定时任务** | 三层——session-only 的 `cron` skill、跨重启的 `HEARTBEAT.md`、OS 持久的 `systemd --user` `.service` + `.timer`（用 `scripts/systemd-sync.sh` 同步）。 |
| **多 Agent** | `provision-agent` skill 在 `../<name>/` 生成 sibling 并给它独立 bot token。可选每 10 分钟状态 digest 的 systemd-user timer。 |
| **安全** | Token 存在 mode 600 的 repo 外文件。Stop hook 阻止”收到 DM 没回就结束 turn”。PreToolUse hook 把 agent 出站 Telegram reply 里的 markdown 语法洗掉，避免 `**粗体**` / `# 标题` 直接作为字面量字符到用户对话框里。 |

---

## 架构

```
┌──────────── 你的 Linux 服务器 ───────┐       ┌─ Telegram ─┐
│                                       │       │            │
│  tmux session   claude-asst           │       │  Bot API   │
│  ┌───────────────────────────────┐   │       │            │
│  │  claude  （借来的壳）          │   │       │            │
│  │  ┌────────┐  ┌───────────────┐ │   │       │            │
│  │  │Persona │  │ Skills + Hooks│ │   │◄─────►│ @yourbot   │
│  │  │*.md    │  │ restart · cron│ │   │       │            │
│  │  │memory/ │  │ provision ... │ │   │       │            │
│  │  └────────┘  └───────────────┘ │   │       │            │
│  │     Telegram plugin (bun)      │   │       │            │
│  └────────────────────────────────┘   │       │            │
│                                       │       │            │
│  ~/.claude/channels/telegram-asst/    │       │            │
│    （token 存这里，不进 repo）         │       │            │
└───────────────────────────────────────┘       └────────────┘
```

高清 SVG：[assets/arch.svg](assets/arch.svg)。

---

## 安装

前置依赖（Linux）：

- [Claude Code](https://docs.claude.com/claude-code)——已装并登录（`claude login`）
- Node ≥ 18
- `sudo apt install tmux jq`（或 `dnf` / `pacman` 对应命令）
- `curl -fsSL https://bun.sh/install | bash`
- 服务器一次性配置：`loginctl enable-linger $USER`（不开 lingering 的话 `systemd --user` timer 会在登出时停掉）

脚手架：

```bash
npx create-hermit-agent
```

CLI 会问你要 Telegram bot token（[@BotFather](https://t.me/BotFather)）和你自己的 Telegram user ID（[@userinfobot](https://t.me/userinfobot)），然后生成 `./asst/`，以 project scope 安装 telegram plugin，把 token 写到 mode 600 的 `~/.claude/channels/telegram-asst/.env`。

启动：

```bash
cd asst && ./start.sh
```

Agent 现在跑在一个叫 `claude-asst` 的 detached tmux session 里。DM 你的 bot 即可。

---

## 第一条消息：asst 会自我介绍

第一次 DM 时 asst 会主动发一段简短引导——怎么跟它聊、哪些自然语言会触发内部命令（压缩上下文、重启、切模型、查状态等）、怎么开更多 agent——然后自己删掉 `FIRST_RUN.md`，以后不再骚扰你。

---

## 开更多 agent

**不要再跑一次 `npx create-hermit-agent`**。直接告诉 asst：

> 帮我新建一个叫 `github-bot` 的 agent，token `123:ABC…`，用来处理 GitHub 通知。

asst 的 `provision-agent` skill 会在 `../github-bot/` 生成 sibling、装它自己的 plugin、在 `claude-github-bot` tmux session 里启动，最后把新 bot 的 `@handle` 回给你。

Agent 之间完全独立：独立 bot token、独立记忆、独立目录。

---

## 自定义

在 agent 目录里改这几个：

| 文件 | 写什么 |
|---|---|
| `IDENTITY.md` | 名字、vibe、一句话使命 |
| `USER.md` | 你自己（pronouns、时区、备注） |
| `AGENTS.md` | `<!-- MISSION-START -->` 块——这个 agent 的具体任务 |
| `TOOLS.md` | `<!-- AGENT-SPECIFIC-START -->` 块——API key、repo 链接、领域知识 |

`SOUL.md` 是核心气质——除非真想换人格否则别碰。

---

## 定时任务

直接告诉 agent 要什么：

> 每 30 分钟扫一下 `memory/today.md`，标记 urgent 的条目。

asst 的 `cron` skill 会处理。跨重启的任务走 `systemd --user` timer：

1. 在 agent 的 `systemd/` 目录放一对 `.service` + `.timer`——复制 `systemd/cron-example.service` 和 `systemd/cron-example.timer`，改 `ExecStart`（指向你要跑的脚本）和 `OnUnitActiveSec`（间隔）。真正执行的活外面包一层 `scripts/with-timeout.sh 1200`——20 分钟是天花板不是目标。
2. 同步到生效目录：`./scripts/systemd-sync.sh .`（幂等：新的 `INSTALL`，改过的 `UPDATE`，一致的 skip；加 `--dry-run` 预览）。脚本会自动 `daemon-reload` 并 `enable --now` 每个 timer。
3. 验证：`systemctl --user list-timers 'hermit-<agent>-*'`，实时日志 `journalctl --user -u hermit-<agent>-<task>.service -f`。

光写文件不会生效——`systemd-sync.sh` 才是"生成"和"运行"之间的那一步。每次加、改、改名 unit 都要再跑一次。timeout 包装有必要：有条 cron 跑偏过一次，12h38m 卡住 3 个 fire 窗口才被人为杀掉。`AGENTS.md` → "Cron Safety" 讲清了纪律。

> **服务器小坑——lingering。** `systemd --user` 服务在用户登出时会停，除非给该用户打开了 lingering。一次性命令：`loginctl enable-linger $USER`（可能需要 sudo）。`systemd-sync.sh` 会在没开的时候警告。

---

## 多 agent 状态汇报

CLI 在这台机器上首次运行时会自动装一个 systemd-user coordinator timer。每 10 分钟 push 一次本机所有 hermit 的状态 digest 到 coordinator 的 Telegram：🟢 idle · 🟨 running · 🟥 stuck · ⚫ down。

- 每台机器只有一个 coordinator。`create-hermit-agent` 发现已存在 `hermit-*-status-reporter.timer` 就跳过，后续 hermit 不会各自再装一份。
- 第一个装的 agent（默认 `asst`）就是 coordinator。它的 unit 在 `~/.config/systemd/user/hermit-asst-status-reporter.{service,timer}`。
- 想关：`systemctl --user disable --now hermit-<coordinator>-status-reporter.timer`。
- 想换 coordinator：先 disable 老的，rm 掉文件（`rm ~/.config/systemd/user/hermit-<old>-status-reporter.{service,timer}`），从新 agent 跑一次 `./scripts/systemd-sync.sh <新-agent-dir>`。

---

## 踩坑排查

| 症状 | 处理 |
|---|---|
| Agent 不回复 | `tmux attach -t claude-<name>` 看现场。也查 `restart.log`、`claude-agent.log`。 |
| Plugin subprocess 没起来 | `./restart.sh` 会自动重试一次。还不行就检查 `~/.claude/channels/telegram-<name>/.env` 是不是 mode 600 且有 token。 |
| `claude plugin install failed` | 确认 `claude` 在 PATH 上且已登录（`claude login`）。 |
| Context 爆 | Telegram 里说「压缩上下文」/「compact」/「精简一下」，agent 会通过 tmux 发 `/compact`。或者 pane 里直接敲 `/compact`。 |
| Timer 没触发 | `systemctl --user list-timers` 看 NEXT 时间；`journalctl --user -u hermit-<name>-<task>.service -n 50` 看上次跑的日志。如果 `Linger=no`，跑 `loginctl enable-linger $USER`。 |
| 新机器上装完 bot 一直没反应 | Claude Code 可能弹了「trust this folder」或「允许 dangerous 模式」TUI 对话框卡在启动。CLI 会自动预先 ack 这两个，但万一失败：`tmux attach -t claude-<name>` 进去回车 dismiss 掉对话框，然后 Ctrl-b d 退出。 |

---

## FAQ

**Claude Code 需不需要预装 telegram plugin？**  
不需要。`create-hermit-agent` 每次创建都会跑 `claude plugin install telegram@claude-plugins-official -s project`。首次从 marketplace 下到共享缓存 `~/.claude/plugins/cache/`，之后新 agent 只做 per-project 注册。你这边零预装。

**Linux / Windows 支持吗？**  
这个 fork 就是 Linux 版。Debian/Ubuntu 和 Rocky/RHEL（带 `systemd --user`）测过。macOS 用户去用上游 [voidborne-d/hermit-agent](https://github.com/voidborne-d/hermit-agent)。Windows 不支持，WSL2 理论可行但没测过。

**多 agent 能共用一个 bot token 吗？**  
不行。Telegram Bot API 给每个 bot 的 update 只发给一个 listener。共用 token 会导致某个 agent 把另一个的消息“劫持”走。每个 agent 必须用 `@BotFather` 单独发的 token。

**Bot token 存在哪？**  
`~/.claude/channels/telegram-<name>/.env`（mode 600，项目外面）。也在 `.claude/settings.local.json` 里（已 gitignore）。

**第一条 DM 会触发 pairing code 吗？**  
不会。CLI 会在 `~/.claude/channels/telegram-<name>/access.json` 里把你的 user ID 预置进 allowlist，所以你自己的 DM 从第一条开始就直通。陌生人摸到 bot `@handle` 发 DM 还是会走 pairing 流程（`dmPolicy: "pairing"`），不会被静默投递进来。

**怎么干净删一个 agent？**

```bash
# 关掉并卸载这个 agent 装过的所有 systemd timer
for u in ~/.config/systemd/user/hermit-<name>-*.{service,timer}; do
  [ -f "$u" ] && systemctl --user disable --now "$(basename "$u")"
done
rm -f ~/.config/systemd/user/hermit-<name>-*.{service,timer}
systemctl --user daemon-reload

# 关掉 tmux session 并删掉工作区
tmux kill-session -t claude-<name> 2>/dev/null
rm -rf <agent-folder>
rm -rf ~/.claude/channels/telegram-<name>
```

Bot 不用了顺手去 `@BotFather` revoke 掉。

---

## License

[MIT](LICENSE)。
