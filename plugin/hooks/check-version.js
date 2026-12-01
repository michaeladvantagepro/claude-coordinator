#!/usr/bin/env node
// UserPromptSubmit hook: tells a project's coordinator when the installed coordinator
// plugin is newer than the version recorded for the project on this computer
// (.claude/coordinator.local.json; older projects: the line in CLAUDE.md). It also keeps
// the sync script's stable launcher in place.
// It must never block or slow a message: everything is wrapped in try/catch and the
// process always exits 0. No network access.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

function parseVersion(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(String(v).trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

// Returns <0, 0 or >0. Unparseable versions compare as equal.
function compareVersions(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (e) {
    return null;
  }
}

function readInput() {
  try {
    const raw = fs.readFileSync(0, 'utf8');
    return raw.trim() ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

function localDate(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// The main checkout of a git worktree (for example a sub-chat's worktree), read from the
// worktree's `.git` file. The folder itself when it isn't a linked worktree.
function mainRoot(dir) {
  const gitFile = readText(path.join(dir, '.git'));
  const m = gitFile && /^gitdir:\s*(.+)$/m.exec(gitFile);
  if (!m) return dir;
  const gitdir = path.resolve(dir, m[1].trim());
  const parts = gitdir.split(/[\\/]/);
  const i = parts.lastIndexOf('worktrees');
  if (i < 1 || parts[i - 1] !== '.git') return dir;
  return parts.slice(0, i - 1).join(path.sep) || dir;
}

// The plugin version applied to this project on this computer. Read from the per-computer
// file `.claude/coordinator.local.json` in the project's main folder first; projects not yet
// moved still have the line in CLAUDE.md. A CLAUDE.md with a coordinator section but no
// version anywhere means this computer has not applied any version yet.
function findRecorded(dirs) {
  for (const dir of dirs) {
    const root = mainRoot(dir);
    try {
      const local = JSON.parse(readText(path.join(root, '.claude', 'coordinator.local.json')) || 'null');
      if (local && parseVersion(local.plugin_version)) return { version: local.plugin_version, dir: root, source: 'local' };
    } catch (e) {
      // unreadable: fall back to CLAUDE.md
    }
    const text = readText(path.join(dir, 'CLAUDE.md'));
    if (!text) continue;
    const m = /Coordinator plugin version:\s*`?(\d+\.\d+\.\d+)/.exec(text);
    if (m) return { version: m[1], dir, source: 'claude-md' };
    if (/^#{1,6}\s+Coordinator and sub-chats\b/im.test(text)) return { version: null, dir: root, source: 'none' };
  }
  return null;
}

// A small launcher at a path that never changes (~/.claude/coordinator/sync.js), so one
// allow rule covers the sync script across plugin updates. It runs this plugin's
// scripts/sync.js; if that folder is gone, the newest installed coordinator plugin's.
// Rewritten only when its content differs. Never throws.
function ensureLauncher(root) {
  try {
    const file = path.join(os.homedir(), '.claude', 'coordinator', 'sync.js');
    const content = [
      '#!/usr/bin/env node',
      "// Written by the coordinator plugin's hook. Runs the installed plugin's sync script, so one",
      '// allow rule keeps working across plugin updates. Rewritten automatically; do not edit.',
      "'use strict';",
      "const fs = require('fs');",
      "const os = require('os');",
      "const path = require('path');",
      `let root = ${JSON.stringify(root)};`,
      "if (!fs.existsSync(path.join(root, 'scripts', 'sync.js'))) {",
      '  try {',
      "    const j = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.claude', 'plugins', 'installed_plugins.json'), 'utf8'));",
      "    const key = Object.keys(j.plugins || {}).find((k) => k.startsWith('coordinator@'));",
      "    const found = [].concat(j.plugins[key] || []).map((e) => e && e.installPath).filter((p) => p && fs.existsSync(path.join(p, 'scripts', 'sync.js')));",
      '    if (found.length) root = found[found.length - 1];',
      '  } catch (e) {}',
      '}',
      "process.env.COORDINATOR_SYNC_LAUNCHED = '1';",
      "require(path.join(root, 'scripts', 'sync.js'));",
      '',
    ].join('\n');
    if (readText(file) === content) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  } catch (e) {
    // never block a message
  }
}

// Release-notes entries newer than `recorded` and up to `installed`, newest first.
function notesBetween(root, recorded, installed) {
  const text = readText(path.join(root, 'RELEASE-NOTES.md'));
  if (!text) return [];
  const entries = [];
  const re = /^##\s+(\d+\.\d+\.\d+)\s*-\s*(.*)$/gm;
  let m;
  while ((m = re.exec(text))) {
    const start = m.index + m[0].length;
    const next = text.indexOf('\n## ', start);
    const body = text.slice(start, next === -1 ? undefined : next).trim(); // keep line breaks: a bulleted entry stays one bullet per line
    entries.push({ version: m[1], date: m[2].trim(), description: body });
  }
  return entries
    .filter((e) => compareVersions(e.version, recorded) > 0 && compareVersions(e.version, installed) <= 0)
    .sort((a, b) => compareVersions(b.version, a.version));
}

// The install record's lastUpdated for the coordinator plugin, in local time.
function updateStamp(installed) {
  const text = readText(path.join(os.homedir(), '.claude', 'plugins', 'installed_plugins.json'));
  if (!text) return null;
  const plugins = (JSON.parse(text) || {}).plugins || {};
  const key = Object.keys(plugins).find((k) => k.startsWith('coordinator@'));
  if (!key) return null;
  const list = [].concat(plugins[key] || []);
  const entry = list.find((e) => e && e.version === installed) || list[0];
  if (!entry || !entry.lastUpdated) return null;
  const d = new Date(entry.lastUpdated);
  if (isNaN(d.getTime())) return null;
  return {
    date: d.toLocaleDateString('en-US', { year: '2-digit', month: 'numeric', day: 'numeric' }),
    time: d
      .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
      .replace(/[  ]/g, ' '),
  };
}

// Per-chat state files pile up, so delete the ones not modified in the last 30 days.
// Never throws.
function cleanOldState(stateDir) {
  try {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    for (const name of fs.readdirSync(stateDir)) {
      if (!name.endsWith('.json')) continue;
      try {
        const file = path.join(stateDir, name);
        if (fs.statSync(file).mtimeMs < cutoff) fs.unlinkSync(file);
      } catch (e) {
        // skip this file
      }
    }
  } catch (e) {
    // no state folder yet, or unreadable: nothing to clean
  }
}

function main() {
  const input = readInput();
  const dirs = [process.env.CLAUDE_PROJECT_DIR, input.cwd, process.cwd()].filter(Boolean);

  const root = path.resolve(__dirname, '..');
  ensureLauncher(root);

  const recorded = findRecorded(dirs);
  if (!recorded) return; // no coordinator record here: not a coordinator project

  const manifest = readText(path.join(root, '.claude-plugin', 'plugin.json'));
  if (!manifest) return;
  const installed = JSON.parse(manifest).version;
  if (!installed) return;
  if (recorded.version && compareVersions(installed, recorded.version) <= 0) return;

  // Each chat is told independently, at most once a local day, until the project's
  // recorded version catches up (the check above then stays silent for every chat).
  // State is keyed by project folder and the chat's session_id (folder alone if the
  // input has none).
  const folder = path.resolve(recorded.dir).toLowerCase();
  const session = typeof input.session_id === 'string' ? input.session_id : '';
  const key = crypto
    .createHash('sha1')
    .update(session ? `${folder}\n${session}` : folder)
    .digest('hex')
    .slice(0, 16);
  const stateDir = path.join(os.homedir(), '.claude', 'coordinator', 'state');
  const stateFile = path.join(stateDir, `${key}.json`);
  const today = localDate(new Date());
  cleanOldState(stateDir);
  let state = {};
  try {
    state = JSON.parse(readText(stateFile) || '{}') || {};
  } catch (e) {
    state = {};
  }
  if (state.lastCheckDate === today) return;

  const stamp = updateStamp(installed);
  // With no version recorded on this computer, only the installed version's notes apply.
  const notes = recorded.version
    ? notesBetween(root, recorded.version, installed)
    : notesBetween(root, '0.0.0', installed).slice(0, 1);

  const lines = [
    'Coordinator plugin update notice (sent by the plugin\'s version check).',
    `Installed coordinator plugin version: ${installed}.`,
    recorded.version
      ? `Version recorded for this project on this computer: ${recorded.version}${recorded.source === 'claude-md' ? ' (still in CLAUDE.md)' : ''}.`
      : 'No version recorded for this project on this computer yet.',
  ];
  if (stamp) lines.push(`Updated on ${stamp.date} ${stamp.time} (local time).`);
  lines.push('Release notes for the versions since the recorded one, newest first:');
  if (notes.length) {
    for (const n of notes) lines.push(`${n.version} (${n.date}):`, n.description);
  } else {
    lines.push('(no release notes found)');
  }
  lines.push(
    'If you are this project\'s coordinator, apply the update yourself in this same turn and leave the note, as references/staying-current.md says. Do not ask the user whether to update. Otherwise ignore this.',
    `(File: ${path.join(root, 'skills', 'coordinator', 'references', 'staying-current.md')})`
  );

  // Record the notice before printing it, so a failure here can never repeat it.
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(stateFile, JSON.stringify({ lastCheckDate: today }));

  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: lines.join('\n') },
    })
  );
}

try {
  main();
} catch (e) {
  // Never block or slow a message.
}
process.exit(0);
