// Smoke test: copy template into /tmp/hermit-smoke-out/ with dummy placeholders
// and sanity-check a few known substitutions.

import { existsSync, rmSync, readFileSync, readdirSync, mkdirSync, writeFileSync, chmodSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TEMPLATE_DIR = resolve(__dirname, '..', 'template');
// TARGET basename must equal vars.AGENT_NAME — `create-hermit-agent.js` uses
// `basename(targetDir)` as agentName, and `scripts/systemd-sync.sh` derives
// the unit prefix from the same basename. If the two diverge, generated
// `Unit=hermit-<name>-...` lines won't match the installed file name and
// `systemctl --user enable` rejects the timer.
const TARGET = '/tmp/smoke-test';

const TEXT_EXTS = new Set(['.md', '.json', '.js', '.ts', '.sh', '.bash', '.zsh', '.plist', '.toml', '.yml', '.yaml', '.tmpl', '.gitkeep', '.gitignore', '.service', '.timer']);
function isTextFile(path) {
  if (path.endsWith('.gitignore') || path.endsWith('.gitkeep')) return true;
  const i = path.lastIndexOf('.');
  if (i < 0) return true;
  return TEXT_EXTS.has(path.slice(i));
}
function substitute(content, vars) {
  return content.replace(/\{\{(\w+)\}\}/g, (m, key) => (key in vars ? vars[key] : m));
}
function walkCopy(srcDir, destDir, vars) {
  if (!existsSync(destDir)) mkdirSync(destDir, { recursive: true });
  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = join(srcDir, entry.name);
    let destName = entry.name;
    if (destName.endsWith('.tmpl')) destName = destName.slice(0, -5);
    const destPath = join(destDir, destName);
    if (entry.isDirectory()) walkCopy(srcPath, destPath, vars);
    else if (entry.isFile()) {
      if (isTextFile(srcPath)) {
        writeFileSync(destPath, substitute(readFileSync(srcPath, 'utf8'), vars));
      } else {
        writeFileSync(destPath, readFileSync(srcPath));
      }
      try { chmodSync(destPath, statSync(srcPath).mode); } catch {}
    }
  }
}

if (existsSync(TARGET)) rmSync(TARGET, { recursive: true, force: true });

const vars = {
  AGENT_NAME:         'smoke-test',
  AGENT_DISPLAY_NAME: 'Smoke Test',
  PERSONA:            'automated smoke-test agent',
  USER_NAME:          'Tester',
  USER_TG_ID:         '9999999',
  TG_BOT_TOKEN:       '<<DUMMY_TOKEN>>',
  BRAVE_API_KEY:      '',
  AGENT_DIR:          TARGET,
  STATE_DIR:          '/tmp/hermit-smoke-state',
  CLAUDE_BIN:         '/usr/local/bin/claude',
};

walkCopy(TEMPLATE_DIR, TARGET, vars);

const isExec = (rel) => {
  try { return (statSync(join(TARGET, rel)).mode & 0o111) !== 0; } catch { return false; }
};
const slurp = (rel) => readFileSync(join(TARGET, rel), 'utf8');

const checks = [
  // -------- Basic substitution --------
  ['settings.json has substituted AGENT_DIR',
    slurp('.claude/settings.json').includes(`"Write(${TARGET}/**)"`)],
  ['settings.local.json exists (no .tmpl)',
    existsSync(join(TARGET, '.claude/settings.local.json'))],
  ['settings.local.json has substituted TG_BOT_TOKEN',
    slurp('.claude/settings.local.json').includes('<<DUMMY_TOKEN>>')],
  ['settings.local.json has substituted CHAT_ID',
    slurp('.claude/settings.local.json').includes('"TELEGRAM_CHAT_ID": "9999999"')],
  ['CLAUDE.md has substituted AGENT_DIR',
    slurp('CLAUDE.md').includes(TARGET)],
  ['IDENTITY.md has substituted display name',
    slurp('IDENTITY.md').includes('Smoke Test')],
  ['TOOLS.md has substituted USER_TG_ID',
    slurp('TOOLS.md').includes('9999999')],
  ['restart.sh has substituted CLAUDE_BIN',
    slurp('restart.sh').includes('/usr/local/bin/claude')],
  ['start.sh exists and is executable', isExec('start.sh')],
  ['tg-reply-check.sh exists and is executable', isExec('.claude/hooks/tg-reply-check.sh')],
  ['no stray {{ placeholder in CLAUDE.md', !slurp('CLAUDE.md').includes('{{')],
  ['no stray {{ in IDENTITY.md', !slurp('IDENTITY.md').includes('{{')],
  ['no stray {{ in TOOLS.md', !slurp('TOOLS.md').includes('{{')],
  ['FIRST_RUN.md present with substituted AGENT_DIR',
    existsSync(join(TARGET, 'FIRST_RUN.md')) && slurp('FIRST_RUN.md').includes(TARGET)],

  // -------- Browser/image layer is GONE --------
  ['no scripts/safe-image.sh (browser/image layer removed)',
    !existsSync(join(TARGET, 'scripts/safe-image.sh'))],
  ['no scripts/chrome-launcher.sh',
    !existsSync(join(TARGET, 'scripts/chrome-launcher.sh'))],
  ['no scripts/browser-lock.sh',
    !existsSync(join(TARGET, 'scripts/browser-lock.sh'))],
  ['no scripts/playwright-mcp-launcher.sh',
    !existsSync(join(TARGET, 'scripts/playwright-mcp-launcher.sh'))],
  ['no scripts/hooks/pre-read-image.sh',
    !existsSync(join(TARGET, 'scripts/hooks/pre-read-image.sh'))],
  ['no scripts/browser/ dir',
    !existsSync(join(TARGET, 'scripts/browser'))],
  ['no .claude/skills/browser-automation/ dir',
    !existsSync(join(TARGET, '.claude/skills/browser-automation'))],
  ['no template/launchd/ dir (replaced by systemd/)',
    !existsSync(join(TARGET, 'launchd'))],
  ['no scripts/launchd-sync.sh (replaced by systemd-sync.sh)',
    !existsSync(join(TARGET, 'scripts/launchd-sync.sh'))],

  // -------- Skills present --------
  ['skills/provision-agent/SKILL.md present',
    existsSync(join(TARGET, '.claude/skills/provision-agent/SKILL.md'))],
  ['skills/add-telegram-user/SKILL.md present',
    existsSync(join(TARGET, '.claude/skills/add-telegram-user/SKILL.md'))],
  ['add-telegram-user frontmatter has owner-only description',
    slurp('.claude/skills/add-telegram-user/SKILL.md').includes('Owner-only')],

  // -------- AGENTS.md --------
  ['AGENTS.md has FIRST_RUN orientation rule',
    slurp('AGENTS.md').includes('If `FIRST_RUN.md` exists')],
  ['AGENTS.md carries Token Safety section',
    (() => {
      const s = slurp('AGENTS.md');
      return s.includes('## Token Safety') && s.includes('Never grep or find the filesystem for tokens') && s.includes('Never echo / print / log a token');
    })()],
  ['AGENTS.md Cron Safety references with-timeout.sh + systemd-sync',
    (() => {
      const s = slurp('AGENTS.md');
      return s.includes('## Cron Safety') && s.includes('with-timeout.sh 1200') && s.includes('Stay strictly on-prompt') && s.includes('systemd-sync.sh');
    })()],
  ['AGENTS.md Shell Safety bans wide find roots (Linux: /, ~, /home/<you>) + xargs grep',
    (() => {
      const s = slurp('AGENTS.md');
      return s.includes('Never `find /`') && s.includes('Never `find ~`') && s.includes('Never `find /home/<you>`') && s.includes('find | xargs grep') && s.includes('-maxdepth 3');
    })()],
  ['AGENTS.md Shell Safety also bans wide Glob/Grep tool patterns',
    (() => {
      const s = slurp('AGENTS.md');
      return s.includes('Glob tool') && s.includes('Grep tool') && s.includes('ripgrep');
    })()],
  ['AGENTS.md no longer carries Image Safety section',
    !slurp('AGENTS.md').includes('## Image Safety')],
  ['AGENTS.md has CLI Commands via Natural Language (no !! sigil, includes restart)',
    (() => {
      const s = slurp('AGENTS.md');
      return s.includes('## CLI Commands via Natural Language')
        && s.includes('exec-cli-command.sh')
        && s.includes('"重启" / "restart"')
        && s.includes('./restart.sh $(cat agent.pid)')
        && !s.includes('`!!compact`');
    })()],
  ['AGENTS.md MCP Registry Safety + cron -p Bot API exception',
    (() => {
      const s = slurp('AGENTS.md');
      return s.includes('## MCP Registry Safety') && s.includes('Cron -p exception') && s.includes('is **permitted**');
    })()],
  ['FIRST_RUN.md uses natural-language examples (no !!)',
    (() => {
      const s = slurp('FIRST_RUN.md');
      return s.includes('压缩上下文') && s.includes('重启') && !s.includes('!!compact');
    })()],

  // -------- systemd scheduling layer --------
  ['systemd-sync.sh exists and is executable', isExec('scripts/systemd-sync.sh')],
  ['systemd-sync.sh has INSTALL/UPDATE verbs and systemctl daemon-reload',
    (() => {
      const s = slurp('scripts/systemd-sync.sh');
      return s.includes('INSTALL') && s.includes('UPDATE') && s.includes('systemctl --user daemon-reload') && s.includes('enable --now');
    })()],
  ['systemd-sync.sh warns if lingering not enabled',
    (() => {
      const s = slurp('scripts/systemd-sync.sh');
      return s.includes('loginctl enable-linger') && s.includes('Linger=yes');
    })()],
  ['systemd/cron-example.service substituted AGENT_DIR + AGENT_NAME',
    (() => {
      const p = join(TARGET, 'systemd/cron-example.service');
      if (!existsSync(p)) return false;
      const s = readFileSync(p, 'utf8');
      return s.includes(TARGET) && s.includes('cron task: EXAMPLE-TASK') && !s.includes('{{');
    })()],
  ['systemd/cron-example.service wraps real work in with-timeout.sh',
    slurp('systemd/cron-example.service').includes('./scripts/with-timeout.sh 1200')],
  ['systemd/cron-example.timer references prefixed service unit',
    slurp('systemd/cron-example.timer').includes('Unit=hermit-smoke-test-cron-example.service')],
  ['TARGET basename matches AGENT_NAME (so unit naming aligns with sync script)',
    TARGET.split('/').pop() === vars.AGENT_NAME],
  ['systemd/status-reporter.service runs multi-agent-status-report.sh',
    (() => {
      const p = join(TARGET, 'systemd/status-reporter.service');
      if (!existsSync(p)) return false;
      const s = readFileSync(p, 'utf8');
      return s.includes('multi-agent-status-report.sh') && s.includes(TARGET);
    })()],
  ['systemd/status-reporter.timer fires every 10min and points at smoke-test service',
    (() => {
      const s = slurp('systemd/status-reporter.timer');
      return s.includes('OnUnitActiveSec=10min') && s.includes('Unit=hermit-smoke-test-status-reporter.service');
    })()],

  // -------- Other scripts --------
  ['hook-tg-strip-markdown.sh exists and is executable', isExec('scripts/hook-tg-strip-markdown.sh')],
  ['with-timeout.sh exists and is executable', isExec('scripts/with-timeout.sh')],
  ['with-timeout.sh has watchdog + timeout-124 semantics',
    (() => {
      const s = slurp('scripts/with-timeout.sh');
      return s.includes('kill -TERM') && s.includes('kill -KILL') && s.includes('exit 124');
    })()],
  ['hook-context-report.sh hardened: 50MB cap + with-timeout wrapping',
    (() => {
      const s = slurp('scripts/hook-context-report.sh');
      return s.includes('MAX_TRANSCRIPT_BYTES') && s.includes('50 * 1024 * 1024') && s.includes('with-timeout.sh') && s.includes('"$WITH_TIMEOUT" 3');
    })()],
  ['multi-agent-status-report.sh has pane_state_check self-heal',
    (() => {
      const s = slurp('scripts/multi-agent-status-report.sh');
      return s.includes('pane_state_check()') && s.includes('tmux capture-pane') && s.includes('healed_') && s.includes('Stop hook likely missed');
    })()],
  ['multi-agent-status-report.sh has stuck-escalation tier (🆘 CRITICAL)',
    (() => {
      const s = slurp('scripts/multi-agent-status-report.sh');
      return s.includes('stuck_counts') && s.includes('🆘') && s.includes('CRITICAL stuck') && s.includes('consider restart');
    })()],
  ['multi-agent-status-report.sh has claude code usage section',
    (() => {
      const s = slurp('scripts/multi-agent-status-report.sh');
      return s.includes('claude code') && s.includes('claude-quota-probe.sh') && s.includes('ccusage') && s.includes('usage_lines');
    })()],
  ['multi-agent-status-report.sh PATH includes ~/.local/bin',
    /export PATH=\$HOME\/\.local\/bin:/.test(slurp('scripts/multi-agent-status-report.sh'))],
  ['multi-agent-status-report.sh PATH no longer mentions /opt/homebrew',
    !slurp('scripts/multi-agent-status-report.sh').includes('/opt/homebrew')],
  ['claude-quota-probe.sh exists and is executable', isExec('scripts/claude-quota-probe.sh')],
  ['claude-quota-probe.sh PATH includes ~/.local/bin',
    /export PATH=\$HOME\/\.local\/bin:/.test(slurp('scripts/claude-quota-probe.sh'))],

  // -------- Hook wiring --------
  ['settings.local.json wires markdown-strip hook for telegram reply+edit',
    (() => {
      const s = JSON.parse(slurp('.claude/settings.local.json'));
      const pre = s.hooks?.PreToolUse || [];
      const match = pre.find(e => e.matcher && e.matcher.includes('mcp__plugin_telegram_telegram__reply') && e.matcher.includes('mcp__plugin_telegram_telegram__edit_message'));
      return !!match && match.hooks?.some(h => h.command?.includes('hook-tg-strip-markdown.sh'));
    })()],
  ['settings.local.json no longer wires Read matcher to pre-read-image.sh',
    (() => {
      const s = JSON.parse(slurp('.claude/settings.local.json'));
      const pre = s.hooks?.PreToolUse || [];
      return !pre.some(e => e.matcher === 'Read');
    })()],
  ['settings.json no longer registers playwright MCP server',
    (() => {
      const s = JSON.parse(slurp('.claude/settings.json'));
      return !s.mcpServers || !s.mcpServers['playwright-browser'];
    })()],

  // -------- Skills cross-checks --------
  ['migrate-openclaw skill present and references systemd-sync.sh + hermit-<name>-',
    (() => {
      const p = join(TARGET, '.claude/skills/migrate-openclaw/SKILL.md');
      if (!existsSync(p)) return false;
      const s = readFileSync(p, 'utf8');
      return s.includes('user_invocable: true')
        && s.includes('systemd-sync.sh')
        && s.includes('~/.openclaw/')
        && s.includes('hermit-<name>-');
    })()],
  ['provision-clone skill exists with npx flow',
    (() => {
      const p = join(TARGET, '.claude/skills/provision-clone/SKILL.md');
      if (!existsSync(p)) return false;
      const s = readFileSync(p, 'utf8');
      return s.includes('npx create-hermit-agent --clone-of') && s.includes('doppel') && s.includes('symlink');
    })()],
  ['provision-agent skill names master/worker roles',
    (() => {
      const s = slurp('.claude/skills/provision-agent/SKILL.md');
      return s.includes('master') && s.includes('worker');
    })()],
  ['provision-agent skill mentions systemd-user timer',
    slurp('.claude/skills/provision-agent/SKILL.md').includes('systemd-user timer')],
  ['provision-clone skill names master/worker roles',
    (() => {
      const s = slurp('.claude/skills/provision-clone/SKILL.md');
      return s.includes('Doppels are always') && s.includes('workers');
    })()],
  ['cron skill recommends systemd-user timer',
    slurp('.claude/skills/cron/SKILL.md').includes('systemd-user timer')],
];

let pass = 0, fail = 0;
for (const [label, result] of checks) {
  if (result) { console.log('✓', label); pass++; }
  else { console.log('✗', label); fail++; }
}
console.log('');
console.log(`Result: ${pass}/${pass+fail} passed`);
if (fail > 0) process.exit(1);
