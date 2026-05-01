<div align="center">

<img src="assets/logo.png" width="200" alt="Hermit Agent logo"/>

# Hermit Agent

**Linux fork of [voidborne-d/hermit-agent](https://github.com/voidborne-d/hermit-agent), trimmed to a research-agent shape (no browser, no image processing). Not a standalone agent framework — a hermit crab that lodges inside Claude Code. One command bootstraps a Telegram-connected Claude Code agent with persona, long-term memory, and durable systemd-user-timer scheduling.**

[English](README.md) · [中文](README.zh-CN.md)

[![npm](https://img.shields.io/npm/v/create-hermit-agent?style=flat-square)](https://www.npmjs.com/package/create-hermit-agent)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](LICENSE)
[![Node 18+](https://img.shields.io/badge/node-18%2B-green?style=flat-square)](https://nodejs.org)
[![Linux](https://img.shields.io/badge/platform-Linux-blue?style=flat-square)](https://www.kernel.org/)
[![Claude Code](https://img.shields.io/badge/Claude_Code-required-orange?style=flat-square)](https://docs.claude.com/claude-code)

</div>

---

## Why a hermit crab?

Claude Code closes its third-party subscription surface, so this agent **lodges inside Claude Code itself** — borrowing the shell, bringing its own body. This Linux fork strips the browser and image-processing layers from the upstream macOS project and reshapes the scheduling layer onto `systemd --user`.

| Borrowed from | What it contributed |
|---|---|
| **[Claude Code](https://docs.claude.com/claude-code)** | The shell. Every agent literally runs inside `claude --dangerously-skip-permissions`. Plugins, MCP, tools, hooks — all native, nothing reimplemented. |
| **Hermas Agent** | Autonomous-evolution pattern and memory-module design. `SOUL.md` + `MEMORY.md` + daily `memory/YYYY-MM-DD.md` logs + dream-style consolidation all inherited. |

---

## 30-second quickstart

```bash
# Prereqs: Claude Code installed & logged in, Node 18+, sudo apt install tmux jq, bun installed
# Server-side one-time setup: loginctl enable-linger $USER  (so timers survive logout)
npx create-hermit-agent
cd asst && ./start.sh
```

Open Telegram, DM the bot you just registered with @BotFather. First DM triggers a one-shot orientation — then the agent stays out of your way.

> **You:** remind me at 3pm to call mom  
> **asst:** scheduled — I'll ping you at 3pm today.

---

## Feature matrix

| Capability | Detail |
|---|---|
| **Persona** | `SOUL / IDENTITY / USER / AGENTS / TOOLS / MEMORY.md` loaded every session. Edit the files → edit the agent. |
| **Long-term memory** | Daily logs at `memory/YYYY-MM-DD.md`, curated long-term at `MEMORY.md`. Survives restarts. |
| **Telegram I/O** | Native reply / react / edit / attachment download via `@claude-plugins-official/telegram`. Group-chat etiquette built in. Just say it in plain English or Chinese — "compact the context" / "压缩上下文" / "switch to opus" / "restart" / "查状态" — and the agent routes to the right Claude Code command. No sigil required. |
| **Lifecycle** | `start.sh` + `restart.sh` wrap the agent in a named `tmux` session. Push alerts when context crosses 100k / 200k / ... / 950k thresholds, or when tool use gets chatty. |
| **Scheduler** | Three tiers — session-only `cron` skill, cross-restart `HEARTBEAT.md`, OS-durable `systemd --user` `.service` + `.timer` units (synced via `scripts/systemd-sync.sh`). |
| **Multi-agent** | `provision-agent` skill spawns siblings at `../<name>/` with their own bot tokens. Optional 10-min digest systemd-user timer. |
| **Safety** | Tokens stored at mode 600 outside the repo. Stop hook blocks turn-end if a Telegram DM got no reply. PreToolUse hook strips markdown from outbound Telegram replies so stray `**bold**` / `# headers` don't land as literal noise in the chat. |

---

## Architecture

```
┌──────────── Your Linux server ───────┐       ┌─ Telegram ─┐
│                                       │       │            │
│  tmux session   claude-asst           │       │  Bot API   │
│  ┌───────────────────────────────┐   │       │            │
│  │  claude  (the borrowed shell)  │   │       │            │
│  │  ┌────────┐  ┌───────────────┐ │   │       │            │
│  │  │Persona │  │ Skills + Hooks│ │   │◄─────►│ @yourbot   │
│  │  │*.md    │  │ restart · cron│ │   │       │            │
│  │  │memory/ │  │ provision ... │ │   │       │            │
│  │  └────────┘  └───────────────┘ │   │       │            │
│  │     Telegram plugin (bun)      │   │       │            │
│  └────────────────────────────────┘   │       │            │
│                                       │       │            │
│  ~/.claude/channels/telegram-asst/    │       │            │
│    (bot token — not in the repo)       │       │            │
└───────────────────────────────────────┘       └────────────┘
```

Higher-res SVG: [assets/arch.svg](assets/arch.svg).

---

## Install

Prereqs (Linux):

- [Claude Code](https://docs.claude.com/claude-code) — installed and logged in (`claude login`)
- Node ≥ 18
- `sudo apt install tmux jq` (or `dnf`/`pacman` equivalent)
- `curl -fsSL https://bun.sh/install | bash`
- One-time on a server: `loginctl enable-linger $USER` (without this, `systemd --user` timers die on logout)

Scaffold:

```bash
npx create-hermit-agent
```

The CLI asks for a Telegram bot token ([@BotFather](https://t.me/BotFather)) and your own Telegram user ID ([@userinfobot](https://t.me/userinfobot)). Then it creates `./asst/`, installs the Telegram plugin at project scope, and writes the token to `~/.claude/channels/telegram-asst/.env` (mode 600).

Start:

```bash
cd asst && ./start.sh
```

The agent now runs in a detached `tmux` session named `claude-asst`. DM the bot.

---

## First DM: asst introduces itself

On first contact, asst sends a one-shot orientation — how to talk to it, which natural-language phrases trigger built-in commands (compact, restart, switch model, status), how to spawn more agents — then deletes its own `FIRST_RUN.md` so it never greets you again.

---

## Spawning more agents

**Don't run `npx create-hermit-agent` a second time.** Tell asst:

> Create a new agent called `github-bot` with token `123:ABC...`. Purpose: triage my GitHub notifications.

asst's `provision-agent` skill scaffolds a sibling at `../github-bot/`, installs its plugin, starts it in a `claude-github-bot` tmux session, and replies with the new bot's `@handle`.

Agents are fully independent: separate bot tokens, separate memory, separate folders.

---

## Customize

Edit these in the agent folder:

| File | What to put there |
|---|---|
| `IDENTITY.md` | Name, vibe, one-line purpose |
| `USER.md` | You — pronouns, timezone, notes |
| `AGENTS.md` | `<!-- MISSION-START -->` block — this agent's mission |
| `TOOLS.md` | `<!-- AGENT-SPECIFIC-START -->` block — API keys, repo links, domain notes |

`SOUL.md` is baseline disposition — don't edit unless you want a different personality.

---

## Scheduled tasks

Just tell the agent what you want:

> Every 30 minutes, scan `memory/today.md` and flag urgent items.

asst's `cron` skill handles it. Tasks that must survive restarts go through `systemd --user` timers:

1. Drop a `.service` + `.timer` pair into your agent's `systemd/` folder — copy `systemd/cron-example.service` and `systemd/cron-example.timer`, edit `ExecStart` (point it at your script) and the `OnUnitActiveSec` cadence. Wrap the real work in `scripts/with-timeout.sh 1200` — 20 min is the ceiling, not a target.
2. Sync to the live user-units dir: `./scripts/systemd-sync.sh .` (idempotent: `INSTALL` new, `UPDATE` changed, skip unchanged; `--dry-run` to preview). The script `daemon-reload`s and `enable --now`s every timer it finds.
3. Confirm: `systemctl --user list-timers 'hermit-<agent>-*'` and `journalctl --user -u hermit-<agent>-<task>.service -f` for live logs.

Writing the unit files alone does NOT activate them — `systemd-sync.sh` is the difference between "generated" and "running". Re-run it any time you add, edit, or rename a unit. And the timeout wrapper is there for a reason: a cron that drifted off-prompt once wedged for 12h38m and blocked three fire windows. `AGENTS.md` → "Cron Safety" documents the discipline.

> **Server gotcha — lingering.** `systemd --user` services stop when you log out unless you've enabled lingering for the user. Run once: `loginctl enable-linger $USER` (may need sudo). `systemd-sync.sh` warns if it's not enabled.

---

## Master vs worker hermits

Each machine has exactly one **master** hermit and any number of **workers**:

- **Master** — the first hermit installed on the machine (typically named `asst`). It owns the multi-agent status digest timer, hosts the `provision-agent` and `provision-clone` skills the user invokes from Telegram, and is the single coordinator that watches every other hermit's pid + state. Created by `npx create-hermit-agent <name>` when no other hermit exists on the box.

- **Worker** — every hermit created after the master, whether via `npx create-hermit-agent <name>` (fresh worker) or `npx create-hermit-agent --clone-of <parent>` (doppel of an existing hermit). Workers run their own Claude Code session and their own Telegram bot, but they do not install a status-reporter timer and they do not provision other hermits — only the master does that.

The master/worker split is enforced by the CLI: if a `hermit-*-status-reporter.timer` already exists in `~/.config/systemd/user/`, the installer skips registering another. So you can't accidentally create a second master, even if you forget the rule. Doppels (`--clone-of`) skip the systemd step entirely and are always workers.

The CLI prints which role each new hermit takes when it finishes scaffolding:

```
✓ Master hermit ready (this host's coordinator).     ← first install
✓ Worker hermit ready (master / coordinator: asst).  ← subsequent installs
✓ Doppel ready (worker hermit, master: asst).        ← --clone-of
```

To hand off mastership to a different hermit, see *Multi-agent status digest* below.

---

## Multi-agent status digest

The CLI automatically installs a systemd-user coordinator timer the first time you run it on a machine. Every 10 minutes it pushes a digest of all hermits on the box to the coordinator's Telegram chat: 🟢 idle · 🟨 running · 🟥 stuck · ⚫ down.

- One coordinator per machine. When `create-hermit-agent` detects an existing `hermit-*-status-reporter.timer`, it skips — subsequent hermits don't stack their own jobs.
- The first agent you install (default `asst`) is the coordinator. Its units live at `~/.config/systemd/user/hermit-asst-status-reporter.{service,timer}`.
- To disable: `systemctl --user disable --now hermit-<coordinator>-status-reporter.timer`.
- To hand off to a different coordinator: disable + remove the old units (`rm ~/.config/systemd/user/hermit-<old>-status-reporter.{service,timer}`), then run `./scripts/systemd-sync.sh <new-agent-dir>` from the new master.

### Claude Code usage block

Each digest also carries a 💰 section summarizing your Claude Code spend:

```
💰 claude code
5h: 18% (resets 7:20am)
week: 14% (resets May 3)
block: $25 · burn $25/h · proj $112 (3h29m left)
today: $145 / 227.5M tok
humanize $84 · d $31 · auramate-engineer $17
```

Three independent data sources, each fails silently:

- **5h + weekly quota %** — there's no `claude --status --json` flag, so `scripts/claude-quota-probe.sh` spawns a throwaway Claude Code REPL in `/tmp/_quota_probe`, drives `/status` → Usage tab via `tmux send-keys`, scrapes the rendered pane, and tears everything down. ~8s per probe; the JSONL transcript Claude Code creates has zero API calls and is deleted right after capture, so it never lands in `ccusage` totals.
- **Active 5h block burn rate + projection** — `npx ccusage blocks --active --json`, parsed for `costUSD`, `burnRate.costPerHour`, `projection.totalCost`, `projection.remainingMinutes`.
- **Today's per-project cost + tokens + top 3 spenders** — `npx ccusage daily --since <today> -i --json`, summed across all `~/.claude/projects/<encoded-cwd>/` transcripts.

Override the probed `claude` binary with `CLAUDE_BIN=/path/to/claude` in the LaunchAgent env if you have multiple installs. Skip the section entirely by removing or chmod-ing `claude-quota-probe.sh` to non-executable — the report falls back gracefully.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| Agent doesn't reply | `tmux attach -t claude-<name>` to see live state. Also check `restart.log`, `claude-agent.log`. |
| Plugin subprocess missing | `./restart.sh` auto-retries once. Still broken? Check `~/.claude/channels/telegram-<name>/.env` is mode 600 with the token. |
| `claude plugin install failed` | Ensure `claude` is on PATH and logged in (`claude login`). |
| Context bloat | Ask on Telegram — "compact" / "压缩上下文" / "精简一下" — the agent fires `/compact` via tmux. Or type `/compact` directly in the pane. |
| Timer didn't fire | `systemctl --user list-timers` to see NEXT firing time; `journalctl --user -u hermit-<name>-<task>.service -n 50` for the last run's log. If `Linger=no`, run `loginctl enable-linger $USER`. |
| Bot silent on a fresh host | Claude Code may have raised the "trust this folder" or "allow dangerous mode" TUI dialog — which blocks startup. The CLI pre-acknowledges both, but if something went wrong, `tmux attach -t claude-<name>`, press Enter to dismiss any pending dialog, then detach with Ctrl-b d. |

---

## FAQ

**Do I need to pre-install the Telegram plugin in Claude Code?**  
No. `create-hermit-agent` runs `claude plugin install telegram@claude-plugins-official -s project` for every new agent. First install downloads to `~/.claude/plugins/cache/`; subsequent agents register against the cache per-project. Zero manual plugin setup.

**Linux / Windows support?**  
This is the Linux fork. Tested on Debian/Ubuntu and Rocky/RHEL with `systemd --user`. macOS users should use the upstream [voidborne-d/hermit-agent](https://github.com/voidborne-d/hermit-agent). Windows is not supported — WSL2 might work but isn't tested.

**Can multiple agents share a bot token?**  
No. Telegram's Bot API routes each bot's updates to exactly one listener. Sharing causes message hijacking. Each agent needs its own `@BotFather`-issued token.

**Where's the bot token stored?**  
`~/.claude/channels/telegram-<name>/.env` (mode 600, outside the project). Also echoed into `.claude/settings.local.json` (gitignored).

**Does the first DM trigger a pairing code?**  
No. The CLI pre-populates `~/.claude/channels/telegram-<name>/access.json` with your user ID pre-allowlisted, so your own DMs pass through from message one. Strangers who find the bot's `@handle` still get the standard pairing challenge (`dmPolicy: "pairing"`), not silent delivery.

**How do I delete an agent cleanly?**

```bash
# Stop & disable any systemd timers this agent installed
for u in ~/.config/systemd/user/hermit-<name>-*.{service,timer}; do
  [ -f "$u" ] && systemctl --user disable --now "$(basename "$u")"
done
rm -f ~/.config/systemd/user/hermit-<name>-*.{service,timer}
systemctl --user daemon-reload

# Stop the tmux session and remove the workspace
tmux kill-session -t claude-<name> 2>/dev/null
rm -rf <agent-folder>
rm -rf ~/.claude/channels/telegram-<name>
```

Also revoke the bot via `@BotFather` if you're done with it.

---

## License

[MIT](LICENSE).
