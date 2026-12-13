#!/usr/bin/env node
// Coordinator sync script: all git work for saving open questions and Coordinator notes
// to GitHub, so every computer that opens the project sees them.
//
// Run it from the project folder (or any worktree of it), always through the stable
// launcher, with the Bash tool:   node ~/.claude/coordinator/sync.js <command> [options]
//
// Commands: status, pull, save, new, list, on, off, resolve, import, applied, allow.
// Rules it keeps: it fetches and reads the remote before creating anything; it works only
// in the .coordinator-sync/ worktree and never touches the main checkout's branch
// or files (apart from .git/info/exclude); it pushes only the coordinator-sync branch;
// it never force-pushes; a rejected push is pulled, merged and retried.
// No dependencies. Every git call has a timeout, so it never blocks for long.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');

const BRANCH = 'coordinator-sync';
// At the project root, not under .claude/: a chat that shares the coordinator's folder
// (the .open-questions chat) can't edit files under .claude/ in the desktop app.
const SYNC_DIR = '.coordinator-sync';
const OLD_SYNC_DIR = path.join('.claude', 'coordinator-sync'); // up to plugin 0.4.14
const LOCAL_FILE = path.join('.claude', 'coordinator.local.json');
const ALLOW_RULE = 'Bash(node ~/.claude/coordinator/sync.js *)';
const OLD_ALLOW_RULE = 'Bash(git push origin coordinator-sync)';
const BRANCH_GITIGNORE = '/OPEN-QUESTIONS.md\n*.conflict.md\n';
const NET_TIMEOUT = 30000;
const LOCAL_TIMEOUT = 20000;

const GIT_ENV = Object.assign({}, process.env, {
  GIT_TERMINAL_PROMPT: '0', // never wait for a password prompt
  GCM_INTERACTIVE: 'never', // Git Credential Manager: no pop-up from a background run
  LC_ALL: 'C',
  LANG: 'C',
});

// ---------- small helpers ----------

const lines = [];
function say(line) {
  lines.push(line);
}
class Stop extends Error {
  constructor(line, code) {
    super(line);
    this.line = line;
    this.code = code === undefined ? 1 : code;
  }
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function git(args, opts = {}) {
  for (let attempt = 0; ; attempt++) {
    const r = cp.spawnSync('git', args, {
      cwd: opts.cwd,
      encoding: 'utf8',
      input: opts.input === undefined ? '' : opts.input,
      timeout: opts.net ? NET_TIMEOUT : LOCAL_TIMEOUT,
      env: GIT_ENV,
      windowsHide: true,
      maxBuffer: 64 * 1024 * 1024,
    });
    if (r.error) {
      const timedOut = r.error.code === 'ETIMEDOUT';
      return { ok: false, code: -1, raw: '', out: '', err: timedOut ? 'timed out' : r.error.message, timedOut };
    }
    const res = {
      ok: r.status === 0,
      code: r.status,
      raw: r.stdout || '',
      out: (r.stdout || '').trim(),
      err: (r.stderr || '').trim(),
    };
    // Another git process on this computer holds the index: wait a moment and retry.
    if (!res.ok && /index\.lock|unable to lock|cannot lock ref/i.test(res.err) && attempt < 10) {
      sleep(300);
      continue;
    }
    return res;
  }
}

function firstLine(s) {
  const l = String(s || '')
    .split(/\r?\n/)
    .map((x) => x.replace(/^(fatal|error|hint|remote):\s*/i, '').trim())
    .filter(Boolean);
  return l[0] || 'unknown error';
}

function exists(p) {
  try {
    fs.statSync(p);
    return true;
  } catch (e) {
    return false;
  }
}

function readText(p) {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch (e) {
    return null;
  }
}

function writeText(p, text) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text);
}

// One form for every path: the part that exists through realpath (so Windows short 8.3
// names and long names come out the same), the rest added as given.
function canonical(x) {
  let head = path.resolve(x);
  const tail = [];
  for (;;) {
    try {
      return path.join(fs.realpathSync.native(head), ...tail);
    } catch (e) {
      const up = path.dirname(head);
      if (up === head) return path.resolve(x);
      tail.unshift(path.basename(head));
      head = up;
    }
  }
}

function samePath(a, b) {
  const n = (x) => {
    const r = canonical(x);
    return process.platform === 'win32' ? r.toLowerCase() : r;
  };
  return n(a) === n(b);
}

function pad(n) {
  return String(Math.floor(Math.abs(n))).padStart(2, '0');
}
function localDate(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function localIso(d = new Date()) {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  return `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${pad(off / 60)}:${pad(off % 60)}`;
}

function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) flags[a.slice(2, eq)] = a.slice(eq + 1);
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) flags[a.slice(2)] = argv[++i];
      else flags[a.slice(2)] = true;
    } else pos.push(a);
  }
  return { pos, flags };
}

// ---------- project, computer, local record ----------

// A chat may name the sync folder (old or new) or a path inside it, even one that no
// longer exists after the move: work from the project folder that holds it.
function projectStart(start) {
  const parts = path.resolve(start).split(/[\\/]+/);
  for (let i = 1; i < parts.length; i++) {
    const old = parts[i - 1] === '.claude' && parts[i].startsWith('coordinator-sync');
    if (old || parts[i].startsWith(SYNC_DIR)) {
      start = parts.slice(0, old ? i - 1 : i).join(path.sep) || path.sep;
      break;
    }
  }
  while (!exists(start) && path.dirname(start) !== start) start = path.dirname(start);
  return canonical(start);
}

// A file named under the old folder after it moved: the same file in the folder in use.
function currentPath(p, file) {
  const abs = canonical(file);
  const oldDir = canonical(path.join(p.root, OLD_SYNC_DIR));
  const rel = path.relative(oldDir, abs);
  if (exists(abs) || rel.startsWith('..') || path.isAbsolute(rel)) return abs;
  return path.join(syncPath(p), rel);
}

function resolveProject(start) {
  const top = git(['rev-parse', '--show-toplevel'], { cwd: start });
  if (!top.ok) return { root: canonical(start), repo: false };
  let root = top.out;
  const wl = git(['worktree', 'list', '--porcelain'], { cwd: start });
  const m = /^worktree (.+)$/m.exec(wl.out);
  if (m) root = m[1];
  const common = git(['rev-parse', '--git-common-dir'], { cwd: start });
  return {
    root: canonical(root),
    repo: true,
    commonDir: path.resolve(start, common.out || '.git'),
  };
}

function readLocal(p) {
  try {
    return JSON.parse(readText(path.join(p.root, LOCAL_FILE)) || 'null');
  } catch (e) {
    return null;
  }
}

function writeLocal(p, fields) {
  const cur = readLocal(p) || {};
  const next = Object.assign({}, cur, fields);
  if (!next.computer) next.computer = computerId(p);
  writeText(path.join(p.root, LOCAL_FILE), JSON.stringify(next, null, 2) + '\n');
  ensureExcluded(p);
  return next;
}

function computerId(p) {
  const local = readLocal(p);
  if (local && local.computer) return local.computer;
  const raw = process.env.COORDINATOR_SYNC_COMPUTER || os.hostname() || 'computer';
  return raw.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'computer';
}

// Keep the per-computer file and the sync folder out of the project's git, without
// editing any tracked file: .git/info/exclude is per clone and never committed.
// The old folder's entries are dropped once nothing is left there to keep out.
function ensureExcluded(p) {
  if (!p.repo) return;
  const file = path.join(p.commonDir, 'info', 'exclude');
  const text = readText(file) || '';
  const want = ['/.claude/coordinator.local.json', `/${SYNC_DIR}/`, `/${SYNC_DIR}.*/`];
  const old = ['/.claude/coordinator-sync/', '/.claude/coordinator-sync.*/'];
  const oldLeft = exists(path.join(p.root, OLD_SYNC_DIR)) || oldAsides(p).length > 0;
  const header = '# coordinator plugin (per computer)';
  const before = text.split(/\r?\n/);
  if (oldLeft) want.push(...old);
  const rows = oldLeft ? before : before.filter((r) => !old.includes(r));
  const missing = want.filter((w) => !rows.includes(w));
  if (!missing.length && rows.length === before.length) return;
  if (missing.length) {
    const at = rows.indexOf(header);
    if (at >= 0) rows.splice(at + 1, 0, ...missing);
    else {
      if (rows[rows.length - 1] === '') rows.pop();
      rows.push(header, ...missing, '');
    }
  }
  writeText(file, rows.join('\n'));
}

function claudeMd(p) {
  return readText(path.join(p.root, 'CLAUDE.md')) || '';
}
function hasCoordinatorSection(p) {
  return /^#{1,6}\s+Coordinator and sub-chats\b/im.test(claudeMd(p));
}
function hasVersionLine(p) {
  return /Coordinator plugin version:\s*`?\d+\.\d+\.\d+/.test(claudeMd(p));
}

function pluginVersion() {
  try {
    return JSON.parse(readText(path.join(__dirname, '..', '.claude-plugin', 'plugin.json'))).version;
  } catch (e) {
    return null;
  }
}

// One sync run at a time per clone (the coordinator and the .open-questions chat may both
// call the script).
function withLock(p, fn) {
  if (!p.repo) return fn();
  const lock = path.join(p.commonDir, 'coordinator-sync.lock');
  const deadline = Date.now() + 20000;
  for (;;) {
    try {
      fs.writeFileSync(lock, `${process.pid} ${Date.now()}`, { flag: 'wx' });
      break;
    } catch (e) {
      try {
        if (Date.now() - fs.statSync(lock).mtimeMs > 120000) {
          fs.unlinkSync(lock); // left behind by a run that died
          continue;
        }
      } catch (e2) {
        continue;
      }
      if (Date.now() > deadline) throw new Stop('BUSY another sync run is still working; try again in a moment.');
      sleep(200);
    }
  }
  try {
    return fn();
  } finally {
    try {
      fs.unlinkSync(lock);
    } catch (e) {
      // already gone
    }
  }
}

// ---------- remote ----------

function pickRemote(p, flags) {
  if (!p.repo) return null;
  if (flags.remote) return flags.remote;
  const list = git(['remote'], { cwd: p.root }).out.split(/\s+/).filter(Boolean);
  if (list.includes('origin')) return 'origin';
  if (list.length === 1) return list[0];
  if (list.length > 1) throw new Stop(`ERROR this project has several remotes and none is called origin (${list.join(', ')}); run again with --remote <name>.`);
  return null;
}

// Fetch and read the project-wide choice. Never decides anything itself.
function readRemote(p, remote) {
  const ls = git(['ls-remote', '--heads', remote, `refs/heads/${BRANCH}`], { cwd: p.root, net: true });
  if (!ls.ok) return { reachable: false, why: firstLine(ls.err) };
  if (!ls.out) return { reachable: true, branch: false, choice: 'unset' };
  const ref = `refs/remotes/${remote}/${BRANCH}`;
  const f = git(['fetch', '--quiet', '--no-tags', remote, `+refs/heads/${BRANCH}:${ref}`], { cwd: p.root, net: true });
  if (!f.ok) return { reachable: false, why: firstLine(f.err) };
  const s = git(['show', `${ref}:sync.json`], { cwd: p.root });
  if (!s.ok) return { reachable: true, branch: true, ref, choice: 'on', legacy: true }; // 0.4.12/0.4.13 branch: it was syncing
  let choice;
  try {
    choice = JSON.parse(s.out).sync;
  } catch (e) {
    choice = null;
  }
  if (choice !== 'on' && choice !== 'off') {
    throw new Stop('ERROR the saved sync choice on GitHub is unreadable (sync.json); nothing was changed.');
  }
  return { reachable: true, branch: true, ref, choice };
}

// ---------- worktree ----------

// The old folder only while moving it failed on this run (see moveOldFolder).
function syncPath(p) {
  return p.syncDir || path.join(p.root, SYNC_DIR);
}

function worktreeRegistered(p, dir) {
  const wl = git(['worktree', 'list', '--porcelain'], { cwd: p.root }).out;
  for (const block of wl.split(/\r?\n\r?\n/)) {
    const m = /^worktree (.+)$/m.exec(block);
    if (m && samePath(m[1], dir || syncPath(p))) return true;
  }
  return false;
}

function isWorktree(p) {
  return p.repo && worktreeRegistered(p) && exists(path.join(syncPath(p), '.git'));
}

function emptyTreeCommit(p, message) {
  const tree = git(['mktree'], { cwd: p.root, input: '' });
  if (!tree.ok) throw new Stop(`ERROR could not start the notes branch: ${firstLine(tree.err)}`);
  const c = git(['commit-tree', tree.out, '-m', message], { cwd: p.root });
  if (!c.ok) throw new Stop(`ERROR could not start the notes branch: ${firstLine(c.err)}`);
  return c.out;
}

// Copy questions and notes from a plain folder into dir. A file that differs from the
// one already there is kept beside it as .conflict.md, so nothing is lost.
function mergeFolderInto(from, dir) {
  for (const sub of ['questions', 'state']) {
    const src0 = path.join(from, sub);
    if (!exists(src0)) continue;
    for (const name of fs.readdirSync(src0)) {
      const src = path.join(src0, name);
      let dest = path.join(dir, sub, name);
      if (exists(dest)) {
        if (readText(dest) === readText(src)) continue;
        dest = dest.replace(/\.md$/, '') + '.conflict.md';
      }
      writeText(dest, readText(src));
    }
  }
}

// ---------- one-time move out of .claude/ (plugin 0.4.15) ----------

// Folders an earlier run set aside next to the old folder (<old>.local-<time>).
function oldAsides(p) {
  const parent = path.join(p.root, path.dirname(OLD_SYNC_DIR));
  const prefix = `${path.basename(OLD_SYNC_DIR)}.`;
  try {
    return fs.readdirSync(parent).filter((n) => n.startsWith(prefix)).map((n) => path.join(parent, n));
  } catch (e) {
    return [];
  }
}

// Up to 0.4.14 the folder was .claude/coordinator-sync/. Move it (a worktree with
// `git worktree move`, so uncommitted questions go with it; a local-only folder by
// renaming) to .coordinator-sync/. Each computer moves its own on its first run; the
// branch doesn't change. If the move fails, the old folder stays in use for this run
// and the next run tries again.
function moveOldFolder(p) {
  const oldDir = path.join(p.root, OLD_SYNC_DIR);
  const newDir = path.join(p.root, SYNC_DIR);
  for (const aside of oldAsides(p)) {
    const to = path.join(p.root, SYNC_DIR + path.basename(aside).slice(path.basename(OLD_SYNC_DIR).length));
    try {
      if (!exists(to)) fs.renameSync(aside, to);
    } catch (e) {
      // left where it is; tried again next run
    }
  }
  if (!exists(oldDir)) return;
  try {
    if (p.repo && worktreeRegistered(p, oldDir)) {
      // `git worktree move` would put it inside an existing folder: set that aside first.
      let aside = null;
      if (exists(newDir)) {
        if (fs.readdirSync(newDir).length === 0) fs.rmdirSync(newDir);
        else {
          aside = `${newDir}.local-${Date.now()}`;
          fs.renameSync(newDir, aside);
        }
      }
      const r = git(['worktree', 'move', oldDir, newDir], { cwd: p.root });
      if (!r.ok) {
        if (aside && !exists(newDir)) fs.renameSync(aside, newDir);
        throw new Error(firstLine(r.err).replace(/[;:,.]+$/, ''));
      }
      if (aside) {
        mergeFolderInto(aside, newDir);
        fs.rmSync(aside, { recursive: true, force: true });
      }
    } else if (!exists(newDir)) {
      fs.renameSync(oldDir, newDir);
    } else {
      mergeFolderInto(oldDir, newDir);
      fs.rmSync(oldDir, { recursive: true, force: true });
    }
    say(`MOVED the notes folder from .claude/coordinator-sync/ to ${SYNC_DIR}/ (one time, on this computer).`);
  } catch (e) {
    if (exists(oldDir)) p.syncDir = oldDir;
    say(`MOVE-LATER could not move the notes folder from .claude/coordinator-sync/ to ${SYNC_DIR}/ (${e.message || e}); still using the old folder, the next run tries again.`);
  }
  ensureExcluded(p);
}

// Make .coordinator-sync/ a worktree on the coordinator-sync branch, keeping any
// questions or notes this computer already had in a plain folder there.
function ensureWorktree(p, remoteInfo) {
  ensureExcluded(p);
  if (isWorktree(p)) return { created: false };
  git(['worktree', 'prune'], { cwd: p.root });
  const dir = syncPath(p);
  let aside = null;
  if (exists(dir)) {
    aside = `${dir}.local-${Date.now()}`;
    try {
      fs.renameSync(dir, aside);
    } catch (e) {
      fs.cpSync(dir, aside, { recursive: true });
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  const hasLocal = git(['show-ref', '--verify', '--quiet', `refs/heads/${BRANCH}`], { cwd: p.root }).ok;
  let r;
  if (hasLocal) r = git(['worktree', 'add', dir, BRANCH], { cwd: p.root });
  else if (remoteInfo && remoteInfo.branch) r = git(['worktree', 'add', '--no-track', '-b', BRANCH, dir, remoteInfo.ref], { cwd: p.root });
  else {
    const start = emptyTreeCommit(p, 'Start coordinator notes');
    const b = git(['branch', BRANCH, start], { cwd: p.root });
    if (!b.ok) throw new Stop(`ERROR could not start the notes branch: ${firstLine(b.err)}`);
    r = git(['worktree', 'add', dir, BRANCH], { cwd: p.root });
  }
  if (!r.ok) {
    if (aside && !exists(dir)) fs.renameSync(aside, dir);
    throw new Stop(`ERROR could not set up the notes folder: ${firstLine(r.err)}`);
  }
  if (aside) {
    mergeFolderInto(aside, dir);
    fs.rmSync(aside, { recursive: true, force: true });
  }
  return { created: true };
}

// ---------- commit, merge, push ----------

function commitAll(wt, message) {
  const paths = ['questions', 'state', 'sync.json', '.gitignore'].filter((x) => exists(path.join(wt, x)));
  if (paths.length) git(['add', '-A', '--', ...paths], { cwd: wt });
  const staged = git(['diff', '--cached', '--quiet'], { cwd: wt });
  if (staged.ok) return false;
  const c = git(['commit', '--quiet', '-m', message], { cwd: wt });
  if (!c.ok) throw new Stop(`ERROR could not save the notes locally: ${firstLine(c.err || c.out)}`);
  return true;
}

function stageText(wt, stage, file) {
  const r = git(['show', `:${stage}:${file}`], { cwd: wt });
  return r.ok ? r.raw : null;
}

// Settle a merge conflict without markers. Returns the ids the user must decide on.
function settleConflicts(wt, computer) {
  const files = git(['diff', '--name-only', '--diff-filter=U'], { cwd: wt }).out.split(/\r?\n/).filter(Boolean);
  const forUser = [];
  for (const file of files) {
    const mine = stageText(wt, 2, file);
    const theirs = stageText(wt, 3, file);
    const abs = path.join(wt, file);
    const both = mine !== null && theirs !== null;
    if (/^questions\/[^/]+\.md$/.test(file) || file === 'state/shared.md') {
      if (both) {
        writeText(abs.replace(/\.md$/, '') + '.conflict.md', mine);
        writeText(abs, theirs);
        forUser.push(file);
      } else writeText(abs, theirs !== null ? theirs : mine);
    } else if (file === `state/${computer}.md`) {
      writeText(abs, mine !== null ? mine : theirs);
    } else if (/^(OPEN-QUESTIONS|COORDINATOR-STATE)\.md$/.test(file)) {
      // Old layout from a computer not yet updated: keep both, the migration sorts it out.
      writeText(abs, [theirs, mine].filter((x) => x !== null).join('\n\n'));
    } else {
      writeText(abs, theirs !== null ? theirs : mine); // sync.json and the rest: the remote decides
    }
    git(['add', '--', file], { cwd: wt });
  }
  return forUser;
}

function mergeRemote(p, wt, ref, computer) {
  const head = git(['rev-parse', 'HEAD'], { cwd: wt }).out;
  const theirs = ref ? git(['rev-parse', '--verify', '--quiet', ref], { cwd: wt }).out : '';
  if (!theirs || head === theirs) return [];
  if (git(['merge-base', '--is-ancestor', theirs, 'HEAD'], { cwd: wt }).ok) return [];
  const m = git(['merge', '--no-edit', '--allow-unrelated-histories', '-m', `Merge notes from GitHub (${computer})`, ref], { cwd: wt });
  if (m.ok) return [];
  const forUser = settleConflicts(wt, computer);
  const unresolved = git(['diff', '--name-only', '--diff-filter=U'], { cwd: wt }).out;
  if (unresolved) {
    git(['merge', '--abort'], { cwd: wt });
    throw new Stop(`ERROR could not combine the notes from GitHub: ${firstLine(m.err || m.out)}`);
  }
  const c = git(['commit', '--no-edit', '--quiet'], { cwd: wt });
  if (!c.ok) {
    git(['merge', '--abort'], { cwd: wt });
    throw new Stop(`ERROR could not combine the notes from GitHub: ${firstLine(c.err || c.out || m.err)}`);
  }
  return forUser;
}

function aheadOf(wt, ref) {
  const r = git(['rev-list', '--count', `${ref}..HEAD`], { cwd: wt });
  return r.ok ? Number(r.out) > 0 : true;
}

// Push only this branch, never forced. A rejected push means the other computer saved
// first: fetch, merge, try again.
function push(p, wt, remote, computer) {
  const ref = `refs/remotes/${remote}/${BRANCH}`;
  const forUser = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = git(['push', '--quiet', remote, `refs/heads/${BRANCH}:refs/heads/${BRANCH}`], { cwd: wt, net: true });
    if (r.ok) {
      git(['fetch', '--quiet', '--no-tags', remote, `+refs/heads/${BRANCH}:${ref}`], { cwd: p.root, net: true });
      return { pushed: true, forUser };
    }
    if (!/rejected|fetch first|non-fast-forward|stale info/i.test(r.err)) {
      return { pushed: false, why: firstLine(r.err), forUser };
    }
    const f = git(['fetch', '--quiet', '--no-tags', remote, `+refs/heads/${BRANCH}:${ref}`], { cwd: p.root, net: true });
    if (!f.ok) return { pushed: false, why: firstLine(f.err), forUser };
    forUser.push(...mergeRemote(p, wt, ref, computer));
    forUser.push(...migrateLegacy(wt, computer).forUser);
  }
  return { pushed: false, why: 'GitHub kept refusing the save; try again in a moment', forUser };
}

// ---------- question files ----------

function parseQuestion(text) {
  const q = { id: '', status: 'open', asked_by: '', asked_on: '', answered_on: '', question: '', context: '', answer: '' };
  const t = String(text || '').replace(/\r\n/g, '\n');
  const fm = /^---\n([\s\S]*?)\n---\n?/.exec(t);
  let body = t;
  if (fm) {
    for (const line of fm[1].split('\n')) {
      const m = /^([a-z_]+):\s*(.*)$/.exec(line);
      if (m) q[m[1]] = m[2].trim();
    }
    body = t.slice(fm[0].length);
  }
  const parts = body.split(/^## +(.+)$/m);
  for (let i = 1; i < parts.length; i += 2) {
    const key = parts[i].trim().toLowerCase();
    const val = parts[i + 1].trim();
    if (key === 'question') q.question = val;
    else if (key === 'context') q.context = val;
    else if (key === 'answer') q.answer = val;
    else if (key.startsWith('original entry')) q.original = val;
  }
  q.status = (q.status || 'open').toLowerCase();
  return q;
}

function fence(text) {
  let f = '~~~~';
  while (text.includes(f)) f += '~';
  return f;
}

function questionText(q) {
  let out =
    `---\nid: ${q.id}\nstatus: ${q.status || 'open'}\nasked_by: ${q.asked_by || ''}\nasked_on: ${q.asked_on || ''}\n` +
    `answered_on: ${q.answered_on || ''}\n---\n\n## Question\n\n${q.question || ''}\n\n## Context\n\n${q.context || ''}\n\n## Answer\n\n${q.answer || ''}\n`;
  if (q.original) {
    const f = fence(q.original);
    out += `\n## Original entry (before plugin 0.4.14)\n\n${f}text\n${q.original}\n${f}\n`;
  }
  return out;
}

function questionsDir(folder) {
  return path.join(folder, 'questions');
}

function readQuestions(folder) {
  const dir = questionsDir(folder);
  if (!exists(dir)) return { list: [], conflicts: [] };
  const list = [];
  const conflicts = [];
  for (const name of fs.readdirSync(dir).sort()) {
    if (!name.endsWith('.md')) continue;
    if (name.endsWith('.conflict.md')) {
      conflicts.push(name.replace(/\.conflict\.md$/, ''));
      continue;
    }
    const q = parseQuestion(readText(path.join(dir, name)));
    if (!q.id) q.id = name.replace(/\.md$/, '');
    q.file = path.join(dir, name);
    list.push(q);
  }
  list.sort((a, b) => (a.asked_on || '').localeCompare(b.asked_on || '') || a.id.localeCompare(b.id));
  return { list, conflicts };
}

function renderList(folder, onlyOpen) {
  const { list, conflicts } = readQuestions(folder);
  const open = list.filter((q) => q.status === 'open');
  const answered = list.filter((q) => q.status === 'answered');
  const other = list.filter((q) => q.status !== 'open' && q.status !== 'answered');
  const out = [
    '# Open questions',
    "Made by the coordinator's sync script from the files in questions/. Don't edit this file; edit the question's own file.",
    `${open.length} open, ${answered.length} answered.`,
  ];
  const head = (q) => `### ${q.id} (${q.asked_on || 'no date'}, asked by ${q.asked_by || 'unknown'})`;
  const block = (q, withAnswer) => {
    const b = ['', head(q)];
    if (conflicts.includes(q.id)) b.push('**Two versions: waiting for the user to pick one.**');
    b.push('', q.question || '(no question text)');
    if (q.context) b.push('', `Context: ${q.context}`);
    if (withAnswer && q.answer) b.push('', `Answer${q.answered_on ? ` (${q.answered_on})` : ''}: ${q.answer}`);
    return b;
  };
  out.push('', '## Open');
  for (const q of open) out.push(...block(q, false));
  if (!onlyOpen) {
    out.push('', '## Answered');
    for (const q of answered) out.push(...block(q, true));
    if (other.length) {
      out.push('', '## Other');
      for (const q of other) out.push(...block(q, true), `Status: ${q.status}`);
    }
  }
  return { text: out.join('\n') + '\n', open: open.length, answered: answered.length, conflicts };
}

function writeList(folder) {
  if (!exists(questionsDir(folder))) return renderList(folder);
  // Never overwrite an old-layout list that is still tracked on the branch.
  if (exists(path.join(folder, '.git')) && git(['ls-files', '--error-unmatch', 'OPEN-QUESTIONS.md'], { cwd: folder }).ok) {
    return renderList(folder);
  }
  const r = renderList(folder);
  writeText(path.join(folder, 'OPEN-QUESTIONS.md'), r.text);
  return r;
}

// Ids: local date and time to the minute plus a short suffix. Imports use a running number
// as the suffix, so the list keeps the original order.
function newId(folder, taken, ordered) {
  const d = new Date();
  const stamp = `Q-${localDate(d).replace(/-/g, '')}-${pad(d.getHours())}${pad(d.getMinutes())}`;
  let n = 0;
  for (;;) {
    const suffix = ordered ? String(++n).padStart(3, '0') : Math.random().toString(36).slice(2, 5).padEnd(3, '0');
    const id = `${stamp}-${suffix}`;
    if (!taken.has(id) && !exists(path.join(questionsDir(folder), `${id}.md`))) {
      taken.add(id);
      return id;
    }
  }
}

// ---------- old layouts (0.4.12/0.4.13 list, or a project's own doc in that format) ----------

const ID_RE = /\bQ(?:-\d{8}-\d{4}(?:-[0-9a-z]+)?|\d+)\b/;

function parseLegacyQuestions(text) {
  const src = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const entries = [];
  const leftover = [];
  let section = '';
  let cur = null;
  let markers = false;
  const finish = () => {
    if (cur) entries.push(cur);
    cur = null;
  };
  for (const line of src) {
    if (/^(<{7}|={7}|>{7})/.test(line)) {
      markers = true;
      finish();
      continue;
    }
    const h2 = /^##\s+(.+)$/.exec(line);
    if (h2 && !line.startsWith('###')) {
      finish();
      section = h2[1].trim();
      continue;
    }
    if (/^#\s/.test(line)) {
      finish();
      continue;
    }
    if (/^###\s+/.test(line)) {
      finish();
      cur = { kind: 'heading', section, raw: [line] };
      continue;
    }
    if (/^[-*]\s+/.test(line) && (!(cur && cur.kind === 'heading') || /^[-*]\s+\**Q(?:-\d{8}|\d+)\b/.test(line))) {
      finish();
      cur = { kind: 'line', section, raw: [line] };
      continue;
    }
    if (cur) {
      cur.raw.push(line);
      continue;
    }
    if (line.trim() && !/^Questions the user deferred/i.test(line.trim())) leftover.push(line);
  }
  finish();
  return { entries: entries.map(legacyToQuestion), leftover, markers };
}

function legacyToQuestion(e) {
  const raw = e.raw.join('\n').replace(/\s+$/, '');
  const first = e.raw[0];
  const q = { id: '', status: '', asked_by: '', asked_on: '', answered_on: '', question: '', context: '', answer: '', original: raw };
  const idm = ID_RE.exec(first);
  if (idm) q.id = idm[0];
  const rest = [];
  if (e.kind === 'heading') {
    q.question = first.replace(/^###\s+/, '').replace(ID_RE, '').replace(/^\s*(\([^)]*\))?\s*[:.-]?\s*/, '').trim();
    for (const line of e.raw.slice(1)) {
      const f = /^\s*[-*]\s+([A-Za-z ]+?)(?:\s*\((\d{4}-\d{2}-\d{2})\))?:\s*(.*)$/.exec(line);
      const key = f ? f[1].trim().toLowerCase() : '';
      if (key === 'asked by') q.asked_by = f[3].trim();
      else if (key === 'date') q.asked_on = f[3].trim();
      else if (key === 'status') q.status = f[3].trim().toLowerCase();
      else if (key === 'answer') {
        q.answer = f[3].trim();
        if (f[2]) q.answered_on = f[2];
      } else rest.push(line);
    }
  } else {
    const body = first.replace(/^[-*]\s+/, '');
    const m = /^(\S+)(?:\s+\((?:version [A-Z]\))?\s*\(?)?\s*\(?(\d{4}-\d{2}-\d{2}),\s*asked by\s+(.+?)\):\s*([\s\S]*)$/.exec(body);
    let text = body;
    if (m) {
      q.asked_on = m[2];
      q.asked_by = m[3].trim();
      text = m[4];
    } else if (q.id) {
      text = body.replace(ID_RE, '').replace(/^\s*[:.-]\s*/, '');
    }
    const am = /\s+Answer(?:\s+\((\d{4}-\d{2}-\d{2})\))?:\s+([\s\S]*)$/.exec(text);
    if (am) {
      q.answer = am[2].trim();
      q.answered_on = am[1] || '';
      text = text.slice(0, am.index);
    }
    q.question = text.trim();
    rest.push(...e.raw.slice(1));
  }
  if (e.section && !/^(open|answered)$/i.test(e.section)) rest.unshift(`Section in the original list: ${e.section}`);
  q.context = rest.join('\n').trim();
  if (!q.question) q.question = raw;
  // Answered only with an answer (or a Status line saying so); otherwise it stays open.
  if (!q.status) q.status = q.answer ? 'answered' : 'open';
  if (q.status !== 'open' && q.status !== 'answered' && /answer/.test(q.status)) q.status = 'answered';
  return q;
}

// Write parsed questions into questions/. An id that already exists with different text
// becomes a second version for the user to pick from; nothing is ever dropped.
function storeQuestions(folder, parsed, defaults) {
  const taken = new Set();
  const added = [];
  const forUser = [];
  for (const q of parsed.entries) {
    if (!q.id) q.id = newId(folder, taken, true);
    if (!q.asked_by && defaults.asked_by) q.asked_by = defaults.asked_by;
    const safe = q.id.replace(/[^A-Za-z0-9-]/g, '-');
    const file = path.join(questionsDir(folder), `${safe}.md`);
    const text = questionText(q);
    if (exists(file)) {
      const old = parseQuestion(readText(file));
      if (old.original && old.original.includes(q.original)) continue; // already moved
      if (readText(file) === text) continue;
      writeText(file.replace(/\.md$/, '') + '.conflict.md', text);
      forUser.push(q.id);
      continue;
    }
    writeText(file, text);
    added.push(q.id);
  }
  if (parsed.leftover.length) {
    const id = newId(folder, taken);
    writeText(
      path.join(questionsDir(folder), `${id}.md`),
      questionText({
        id,
        status: 'open',
        asked_by: 'move to one file per question',
        asked_on: localDate(),
        question: 'Text from the old list that was not a question entry. Keep it, turn it into questions, or drop it?',
        context: parsed.leftover.join('\n'),
      })
    );
    added.push(id);
  }
  return { added, forUser };
}

function migrateLegacy(wt, computer) {
  const tracked = (f) => git(['ls-files', '--error-unmatch', f], { cwd: wt }).ok;
  const result = { migrated: false, added: [], forUser: [], markers: false };
  const oq = path.join(wt, 'OPEN-QUESTIONS.md');
  if (tracked('OPEN-QUESTIONS.md')) {
    const parsed = parseLegacyQuestions(readText(oq));
    const r = storeQuestions(wt, parsed, {});
    result.added = r.added;
    result.forUser = r.forUser;
    result.markers = parsed.markers;
    git(['rm', '--quiet', '--cached', '--', 'OPEN-QUESTIONS.md'], { cwd: wt });
    fs.rmSync(oq, { force: true });
    result.migrated = true;
  }
  if (tracked('COORDINATOR-STATE.md')) {
    const old = readText(path.join(wt, 'COORDINATOR-STATE.md')) || '';
    const shared = path.join(wt, 'state', 'shared.md');
    const before = readText(shared);
    const moved = `## Moved from COORDINATOR-STATE.md on ${localDate()}\n\nRunning chats listed here belong to whichever computer started them; each coordinator moves its own into its computer's file.\n\n${old.trim()}\n`;
    writeText(shared, before ? `${before.replace(/\s+$/, '')}\n\n${moved}` : `# Coordinator state (shared)\n\n${moved}`);
    git(['rm', '--quiet', '--', 'COORDINATOR-STATE.md'], { cwd: wt });
    result.migrated = true;
  }
  if (tracked('.gitattributes')) {
    git(['rm', '--quiet', '--', '.gitattributes'], { cwd: wt });
    result.migrated = true;
  }
  if (!exists(path.join(wt, 'sync.json'))) {
    writeText(path.join(wt, 'sync.json'), JSON.stringify({ sync: 'on', changed_by: computer, changed_at: localIso() }, null, 2) + '\n');
    result.migrated = true;
  }
  if (readText(path.join(wt, '.gitignore')) !== BRANCH_GITIGNORE) {
    writeText(path.join(wt, '.gitignore'), BRANCH_GITIGNORE);
  }
  if (result.migrated) commitAll(wt, `Move notes to one file per question (${computer})`);
  return result;
}

// ---------- the main sync routine (pull and save) ----------

function folderFor(p) {
  return syncPath(p);
}

function reportList(folder) {
  const r = writeList(folder);
  say(`QUESTIONS ${r.open} open, ${r.answered} answered. List: ${path.join(folder, 'OPEN-QUESTIONS.md')}`);
  return r;
}

function reportForUser(forUser, folder) {
  const ids = [...new Set(forUser)];
  for (const f of ids) {
    const id = path.basename(f).replace(/\.md$/, '');
    if (id === 'shared') {
      say(`STATE-CONFLICT both computers changed the shared Coordinator state. GitHub's version: ${path.join(folder, 'state', 'shared.md')}; this computer's: ${path.join(folder, 'state', 'shared.conflict.md')}. Combine them into shared.md yourself (no need to ask the user), delete the .conflict.md file, then run save.`);
    } else {
      say(`CONFLICT ${id}: both computers changed this question. Other version (from GitHub): ${path.join(folder, 'questions', id + '.md')}; this computer's version: ${path.join(folder, 'questions', id + '.conflict.md')}. Show the user both and ask which stands, then run: resolve ${id} other   or   resolve ${id} this`);
    }
  }
  return ids.length;
}

function syncNow(p, flags, message, assume) {
  const computer = computerId(p);
  const folder = folderFor(p);
  if (!p.repo) {
    reportList(folder);
    say('LOCAL this project is not in git; questions are kept on this computer only.');
    return 0;
  }
  const remote = pickRemote(p, flags);
  if (!remote) {
    reportList(folder);
    say('LOCAL this project has no GitHub copy; questions are kept on this computer only.');
    writeLocal(p, { sync: 'none', sync_checked: localIso() });
    return 0;
  }
  const info = readRemote(p, remote);
  const local = readLocal(p);
  if (!info.reachable) {
    const last = local && local.sync;
    if (last === 'on' && isWorktree(p)) {
      const saved = commitAll(folder, message || `Save notes (${computer})`);
      reportList(folder);
      say(`NOT-SENT GitHub could not be reached (${info.why}). ${saved ? 'Saved on this computer; ' : ''}it goes out with the next save.`);
    } else {
      reportList(folder);
      say(`OFFLINE GitHub could not be reached (${info.why}); last known choice: ${last || 'none'}. Saved on this computer only.`);
    }
    return 0;
  }
  const choice = assume || info.choice;
  // A new computer gets its record only once the project has a choice, so the
  // second-computer question is not lost if the user hasn't answered yet.
  if (local || choice !== 'unset') writeLocal(p, { sync: choice, sync_checked: localIso() });
  if (choice !== 'on' && !assume) {
    if (isWorktree(p) && info.choice === 'off') commitAll(folder, message || `Save notes (${computer})`);
    reportList(folder);
    if (info.choice === 'off') say('SYNC off for this project (chosen on GitHub). Questions stay on this computer.');
    else nextForUnset(p, local);
    return 0;
  }
  const ref = `refs/remotes/${remote}/${BRANCH}`;
  const joined = ensureWorktree(p, info).created;
  const forUser = [];
  // The local copy may still be in the old layout too: move it before combining.
  const early = info.legacy && info.ref ? migrateLegacy(folder, computer) : { migrated: false, added: [], forUser: [] };
  forUser.push(...early.forUser);
  commitAll(folder, message || `Save notes (${computer})`);
  forUser.push(...mergeRemote(p, folder, ref, computer));
  const mig = migrateLegacy(folder, computer);
  forUser.push(...mig.forUser);
  let pushed = { pushed: true, forUser: [] };
  if (aheadOf(folder, ref)) pushed = push(p, folder, remote, computer);
  forUser.push(...pushed.forUser);
  reportList(folder);
  if (early.migrated || mig.migrated) {
    const n = early.added.length + mig.added.length;
    const markers = early.markers || mig.markers ? '; the old list had conflict markers, both versions kept' : '';
    say(`MIGRATED moved the old list and state to the new layout (${n} question${n === 1 ? '' : 's'} moved${markers}).`);
  }
  if (joined) say('JOINED this computer now saves open questions and notes to GitHub (the project chose sync on).');
  say(pushed.pushed ? `SYNC ${choice}. Saved and up to date with GitHub.` : `NOT-SENT ${pushed.why}. Saved on this computer; it goes out with the next save.`);
  say(`STATE shared: ${path.join(folder, 'state', 'shared.md')}  this computer (${computer}): ${path.join(folder, 'state', computer + '.md')}`);
  return reportForUser(forUser, folder) ? 2 : 0;
}

function nextForUnset(p, local) {
  if (!local && hasCoordinatorSection(p)) {
    say('SYNC unset. NEW-COMPUTER: this project already has a coordinator but this computer has no record. Ask the user the second-computer question, then run on (yes) or off (no).');
  } else {
    say('SYNC unset (single computer). Nothing to set up; questions stay on this computer.');
  }
}

// ---------- commands ----------

function cmdStatus(p, flags) {
  const local = readLocal(p);
  const computer = computerId(p);
  say(`COMPUTER ${computer}${local ? '' : ' (no record on this computer yet)'}`);
  const installed = pluginVersion();
  say(`VERSION recorded on this computer: ${(local && local.plugin_version) || 'none'}; installed: ${installed || 'unknown'}${hasVersionLine(p) ? '; CLAUDE.md still has the old version line' : ''}`);
  const folder = folderFor(p);
  const r = renderList(folder);
  say(`QUESTIONS ${r.open} open, ${r.answered} answered${r.conflicts.length ? `; waiting for the user: ${r.conflicts.join(', ')}` : ''}`);
  if (!p.repo) return say('SYNC none: this project is not in git.'), 0;
  const remote = pickRemote(p, flags);
  if (!remote) return say('SYNC none: this project has no GitHub copy.'), 0;
  const info = readRemote(p, remote);
  if (!info.reachable) return say(`SYNC unknown: GitHub could not be reached (${info.why}); last known: ${(local && local.sync) || 'none'}.`), 0;
  if (info.choice === 'unset') return nextForUnset(p, local), 0;
  const here = isWorktree(p);
  say(`SYNC ${info.choice} (chosen on GitHub)${info.legacy ? ', old layout: the next pull moves it to the new layout' : ''}${info.choice === 'on' && !here ? '; this computer has not joined yet: run pull' : ''}.`);
  return 0;
}

function cmdOnOff(p, flags, want) {
  if (!p.repo) throw new Stop('ERROR this project is not in git, so nothing can be saved to GitHub.');
  const remote = pickRemote(p, flags);
  if (!remote) throw new Stop('ERROR this project has no GitHub copy, so nothing can be saved there.');
  const computer = computerId(p);
  const info = readRemote(p, remote);
  if (!info.reachable) throw new Stop(`ERROR GitHub could not be reached (${info.why}); nothing was changed. Try again later.`);
  if (info.choice !== 'unset' && info.choice !== want && !flags.change) {
    writeLocal(p, { sync: info.choice, sync_checked: localIso() });
    throw new Stop(`REMOTE-SAYS ${info.choice}: this project's choice on GitHub is already "${info.choice}". Nothing was changed. Only if the user asks to change it, run ${want} --change.`, 3);
  }
  const record = JSON.stringify({ sync: want, changed_by: computer, changed_at: localIso() }, null, 2) + '\n';
  if (want === 'off' && info.choice === 'unset') {
    // Record "off" without setting anything up on this computer.
    const blob = git(['hash-object', '-w', '--stdin'], { cwd: p.root, input: record });
    const tree = git(['mktree'], { cwd: p.root, input: `100644 blob ${blob.out}\tsync.json\n` });
    const commit = git(['commit-tree', tree.out, '-m', `Sync off (${computer})`], { cwd: p.root });
    if (!blob.ok || !tree.ok || !commit.ok) throw new Stop(`ERROR could not record the choice: ${firstLine(blob.err || tree.err || commit.err)}`);
    const r = git(['push', '--quiet', remote, `${commit.out}:refs/heads/${BRANCH}`], { cwd: p.root, net: true });
    if (!r.ok) {
      if (/rejected|fetch first|non-fast-forward/i.test(r.err)) throw new Stop('RETRY another computer recorded a choice at the same moment; run status and follow what it says.');
      throw new Stop(`ERROR could not record the choice on GitHub: ${firstLine(r.err)}`);
    }
    writeLocal(p, { sync: 'off', sync_checked: localIso() });
    say('SYNC off recorded on GitHub for this project. Questions stay on each computer.');
    return 0;
  }
  // Turning sync on, or changing an existing choice on the user's request.
  ensureWorktree(p, info);
  const folder = syncPath(p);
  const forUser = [];
  if (info.branch) {
    forUser.push(...mergeRemote(p, folder, info.ref, computer));
    if (info.legacy) forUser.push(...migrateLegacy(folder, computer).forUser);
  }
  writeText(path.join(folder, 'sync.json'), record);
  writeText(path.join(folder, '.gitignore'), BRANCH_GITIGNORE);
  commitAll(folder, `Sync ${want} (${computer})`);
  writeLocal(p, { sync: want, sync_checked: localIso() });
  reportForUser(forUser, folder);
  const code = syncNow(p, flags, `Save notes (${computer})`, want);
  if (want === 'on') say(info.branch ? 'SYNC on recorded on GitHub for this project.' : 'SYNC on: started saving open questions and notes to GitHub for this project.');
  else say('SYNC off recorded on GitHub for this project.');
  return forUser.length ? 2 : code;
}

function cmdNew(p, flags) {
  const folder = folderFor(p);
  fs.mkdirSync(questionsDir(folder), { recursive: true });
  const n = Math.max(1, Math.min(200, Number(flags.count) || 1));
  const taken = new Set();
  for (let i = 0; i < n; i++) {
    const id = newId(folder, taken);
    say(`NEW ${id} ${path.join(questionsDir(folder), id + '.md')}`);
  }
  say('Write each file in the question format (see open-questions-sync.md), then run save.');
  return 0;
}

function cmdList(p, flags) {
  const r = renderList(folderFor(p), !!flags.open);
  process.stdout.write(r.text);
  return 0;
}

function cmdResolve(p, flags, id, keep) {
  if (!id || !/^(this|other)$/.test(keep || '')) throw new Stop('ERROR usage: resolve <question id | shared> this|other');
  const folder = folderFor(p);
  const file = id === 'shared' ? path.join(folder, 'state', 'shared.md') : path.join(questionsDir(folder), `${id}.md`);
  const alt = file.replace(/\.md$/, '') + '.conflict.md';
  if (!exists(alt)) throw new Stop(`ERROR there is no second version of ${id} waiting.`);
  if (keep === 'this') fs.copyFileSync(alt, file);
  fs.rmSync(alt, { force: true });
  say(`RESOLVED ${id}: kept ${keep === 'this' ? "this computer's" : 'the other'} version.`);
  return syncNow(p, flags, `Keep ${keep === 'this' ? "this computer's" : 'the other'} version of ${id} (${computerId(p)})`);
}

function cmdImport(p, flags, file) {
  if (!file) throw new Stop('ERROR usage: import <file>');
  const text = readText(currentPath(p, file));
  if (text === null) throw new Stop(`ERROR cannot read ${file}`);
  const parsed = parseLegacyQuestions(text);
  if (!parsed.entries.length) {
    say(`IMPORT-NONE no entries in the known list formats were found in ${file}. Move the questions by hand: run new --count <n>, then write each one in full.`);
    return 0;
  }
  const folder = folderFor(p);
  const r = storeQuestions(folder, parsed, { asked_by: flags.by || '' });
  say(`IMPORTED ${r.added.length} questions from ${file} (full text kept; the original file is unchanged).`);
  for (const id of r.added) say(`  ${id}`);
  if (parsed.leftover.length) say(`  Text that was not a question entry went into its own question so nothing is lost (${parsed.leftover.length} lines).`);
  const code = syncNow(p, flags, `Move questions from ${path.basename(file)} (${computerId(p)})`);
  return reportForUser(r.forUser, folder) ? 2 : code;
}

function cmdApplied(p, flags) {
  const version = flags.version || pluginVersion();
  if (!version) throw new Stop('ERROR could not read the installed plugin version.');
  const rec = writeLocal(p, { plugin_version: version });
  say(`APPLIED ${version} recorded for this project on this computer (${rec.computer}) in ${path.join(p.root, LOCAL_FILE)}.`);
  if (hasVersionLine(p)) say('CLAUDE.md still has the old "Coordinator plugin version" line: remove it and commit locally (one time).');
  return 0;
}

// Adds the one allow rule. Run only after the user said yes.
function cmdAllow(p, flags) {
  const file = flags.settings ? path.resolve(flags.settings) : path.join(os.homedir(), '.claude', 'settings.json');
  const before = readText(file);
  let json = {};
  if (before !== null && before.trim()) {
    try {
      json = JSON.parse(before);
    } catch (e) {
      throw new Stop(`ERROR ${file} is not valid JSON; nothing was changed.`);
    }
  }
  if (!json.permissions || typeof json.permissions !== 'object') json.permissions = {};
  const allow = Array.isArray(json.permissions.allow) ? json.permissions.allow : [];
  const had = allow.includes(ALLOW_RULE);
  json.permissions.allow = allow.filter((r) => r !== OLD_ALLOW_RULE);
  if (!had) json.permissions.allow.push(ALLOW_RULE);
  const removedOld = allow.length !== json.permissions.allow.length - (had ? 0 : 1);
  if (had && !removedOld) {
    say('ALLOW already in place; nothing changed.');
    return 0;
  }
  const after = JSON.stringify(json, null, 2) + '\n';
  JSON.parse(after);
  writeText(file, after);
  try {
    JSON.parse(readText(file));
  } catch (e) {
    if (before !== null) writeText(file, before);
    throw new Stop(`ERROR the edit left ${file} unreadable, so it was undone.`);
  }
  say(`ALLOW added "${ALLOW_RULE}" to ${file}${removedOld ? ` and removed the old "${OLD_ALLOW_RULE}"` : ''}.`);
  return 0;
}

const USAGE =
  'usage: sync.js <status|pull|save [message]|new [--count n]|list [--open]|on|off [--change]|resolve <id|shared> this|other|import <file> [--by <chat>]|applied|allow [--settings <file>]> [--project <dir>] [--remote <name>]';

function main(argv) {
  const { pos, flags } = parseArgs(argv);
  const cmd = pos[0];
  if (!cmd || cmd === 'help' || flags.help) {
    say(USAGE);
    return cmd ? 0 : 1;
  }
  const p = resolveProject(projectStart(flags.project ? path.resolve(flags.project) : process.cwd()));
  if (exists(path.join(p.root, OLD_SYNC_DIR)) || oldAsides(p).length) {
    try {
      withLock(p, () => moveOldFolder(p));
    } catch (e) {
      if (!(e instanceof Stop)) throw e;
      // Another run holds the lock: keep using the old folder and move it next time.
      if (exists(path.join(p.root, OLD_SYNC_DIR))) p.syncDir = path.join(p.root, OLD_SYNC_DIR);
    }
  }
  switch (cmd) {
    case 'status':
      return cmdStatus(p, flags);
    case 'pull':
    case 'save':
      return withLock(p, () => syncNow(p, flags, cmd === 'save' ? pos.slice(1).join(' ') || flags.message : ''));
    case 'new':
      return cmdNew(p, flags);
    case 'list':
      return cmdList(p, flags);
    case 'on':
    case 'off':
      return withLock(p, () => cmdOnOff(p, flags, cmd));
    case 'resolve':
      return withLock(p, () => cmdResolve(p, flags, pos[1], pos[2]));
    case 'import':
      return withLock(p, () => cmdImport(p, flags, pos[1]));
    case 'applied':
      return cmdApplied(p, flags);
    case 'allow':
      return cmdAllow(p, flags);
    default:
      say(`ERROR unknown command "${cmd}". ${USAGE}`);
      return 1;
  }
}

if (require.main === module || process.env.COORDINATOR_SYNC_LAUNCHED === '1') {
  let code = 0;
  try {
    code = main(process.argv.slice(2));
  } catch (e) {
    if (e instanceof Stop) {
      say(e.line);
      code = e.code;
    } else {
      say(`ERROR ${e && e.message ? e.message.split('\n')[0] : e}`);
      code = 1;
    }
  }
  if (lines.length) process.stdout.write(lines.join('\n') + '\n');
  process.exitCode = code;
}

module.exports = { parseLegacyQuestions, parseQuestion, questionText, renderList, storeQuestions, ALLOW_RULE, SYNC_DIR, projectStart, main };
