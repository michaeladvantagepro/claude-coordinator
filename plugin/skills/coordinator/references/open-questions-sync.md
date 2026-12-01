# Open questions and state across computers

Chats exist on one computer only, so the questions and the Coordinator state also live in
two files on a branch that syncs through the project's remote. Two files, one branch.

- `OPEN-QUESTIONS.md`: written only by the `.open-questions` chat. This is the second
  exception to "only the coordinator edits shared files".
- `COORDINATOR-STATE.md`: written only by you. After every Coordinator state update, copy
  the current section into it, then commit and push as below.
- Neither of you ever edits the other's file.

## The branch

- Applies when the project's work is in a git repo that has a remote. The branch is
  `coordinator-sync`. It holds those two files and a `.gitattributes` and nothing else, has
  no project files, and is never merged into main or any other branch. `.gitattributes`
  holds the one line `OPEN-QUESTIONS.md merge=union`, so lines added on two computers are
  both kept instead of conflicting.
- Work on it only through a separate worktree at `.claude/coordinator-sync/` in the project
  folder, so main's checkout is never touched. Make sure `.claude/coordinator-sync/` is
  git-ignored on main, the same way as `.claude/handbacks/` (see `sub-chats.md`), and
  commit that locally.
- Create it if missing:
  - If the remote already has `coordinator-sync` (another computer made it), fetch it and
    add the worktree from it:
    `git worktree add -b coordinator-sync .claude/coordinator-sync origin/coordinator-sync`.
  - Otherwise create it empty:
    `git worktree add --orphan -b coordinator-sync .claude/coordinator-sync`, then in it
    write `.gitattributes`, `git add .gitattributes`,
    `git commit -m "Start coordinator-sync"` and `git push -u origin coordinator-sync`.
  - If the branch exists but has no `.gitattributes`, add and commit it with the next
    write.
- No remote, or no git repo: no branch and no worktree. `OPEN-QUESTIONS.md` sits in the
  project folder and is edited in place, and nothing syncs. Say once, in one line, that
  the questions won't sync across computers. With no project folder at all, the questions
  live only in the `.open-questions` chat.

## Writing a file (the routine)

In the sync worktree, every time, in this order:

1. `git pull --rebase`. If you write `OPEN-QUESTIONS.md`, reread it now and run the
   duplicate check (see "When something goes wrong").
2. Edit your file.
3. `git add <file>`, then `git commit -m "<what changed>" -- <file>`. Commit only that file.
4. Push: set the working directory to the sync worktree first (a separate step), then run
   exactly `git push origin coordinator-sync` as its own command. Never chain it with
   another command and never add flags or other words. If the tool asks for a description
   of the command, use: "Sync open questions and coordinator notes only: coordinator-sync
   branch, no project files, no deploy".

If the pull refuses because the other file has an unsaved edit, the other writer is
mid-edit: wait a moment and pull again.

## Pushing this branch needs no ask

This is the one exception to "ask before pushing". It is only for `coordinator-sync`:
nothing on it can deploy and no project work goes with it. It never covers main, any
other branch, or a bare `git push`. Always name the branch. Push only to the project's
existing remote, the way the project already pushes: its own pinned account, script or
credentials (see its rules file). Never switch accounts. If that method can't push this
branch, keep the commit and say so in one line instead of trying another way. Never
force-push.

## The approval box (once per computer)

Claude's own permission system may still show an approval box for that push. The first
time this computer is about to push the branch (at setup, or the first use here), read the
user's `~/.claude/settings.json` (Windows: `%USERPROFILE%\.claude\settings.json`) and the
`sync_push_allow_rule` key in the coordinator config (see `config-format.md`).

- If `permissions.allow` already holds `Bash(git push origin coordinator-sync)`, or the key
  is set, do nothing.
- Otherwise ask once, in one line, for example: "Let open-question syncs push without an
  approval box? This adds one rule that allows only `git push origin coordinator-sync`;
  every other push still asks."
- On a yes, add that one string to `permissions.allow` with a small edit that changes
  nothing else (create the array or the file only if missing). Then check the file is still
  valid JSON. If it isn't, undo the edit and tell the user. Record
  `sync_push_allow_rule: added` in the config.
- On a no, record `sync_push_allow_rule: declined` and never ask again on this computer.
- Never add the rule without a yes.

## When something goes wrong

- **Conflict on the pull** (both computers edited the file): stop. Keep both versions in
  the file, each under a clear label (git's `<<<<<<<` markers are fine; during a rebase the
  upper part is the other computer's version and the lower part is this computer's), finish
  the rebase with the file as it is, and make no other edit. Tell the user in one line, with
  the file name. They say which version stands, and the writer then edits it and pushes.
- **Duplicate check** (`OPEN-QUESTIONS.md`, after every pull): the union merge can keep both
  versions of an entry that both computers edited. If an id appears twice, or an older
  multi-line entry has a repeated field line (two `Status` or two `Answer` lines), keep
  both versions, label them clearly (for example `(version A)` and `(version B)` after the
  id), make no other edit, and tell the user in one line, as above. Different new
  questions side by side are fine and need no message.
- **Push fails** (offline, no access): keep the local commit, tell the user in one line,
  and push again with the next change. If it was rejected because the other computer
  pushed first, run `git pull --rebase` again, the duplicate check, then push again.

## Reading it on another computer

- On your first reply of the day, and when the user says they switched computers, run
  `git pull --rebase` in the sync worktree (create the worktree first if this computer has
  none) and read both files before anything else. If `COORDINATOR-STATE.md` is newer than
  the project index's Coordinator state, or that section is missing, use it, and say in
  one line what you took from it. Chat sessions listed in it belong to the other computer.
- The `.open-questions` chat pulls before every edit (step 1 above).

## `OPEN-QUESTIONS.md`

Keep a short header line saying what the file is. If the project's own rules require
frontmatter on docs, follow them. One line per question, so the union merge can't mix two
entries that share text. Open ones first, answered ones below; answering a question moves
its line down. New ids are built from the local date and time to the minute, like
`Q-20261130-2145`, so two computers never pick the same one; if that id exists, add `-2`,
`-3`. Keep older `Q1`-style ids and older multi-line entries as they are. Ids are never
reused.

```text
# Open questions: <project-name>
Questions the user deferred, kept by the .open-questions chat. Synced on the coordinator-sync branch.

## Open
- Q-20261130-2145 (YYYY-MM-DD, asked by <chat title>): <question>

## Answered
- Q-20261130-2100 (YYYY-MM-DD, asked by <chat title>): <question> Answer (YYYY-MM-DD): <answer>
```

`COORDINATOR-STATE.md` starts with a header line (what it is, and the date of its last
update), then the Coordinator state section as is.
