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
  `coordinator-sync`. It holds those two files and nothing else, has no project files, and
  is never merged into main or any other branch.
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
    `git commit --allow-empty -m "Start coordinator-sync"` and
    `git push -u origin coordinator-sync`.
- No remote, or no git repo: no branch and no worktree. `OPEN-QUESTIONS.md` sits in the
  project folder and is edited in place, and nothing syncs. Say once, in one line, that
  the questions won't sync across computers. With no project folder at all, the questions
  live only in the `.open-questions` chat.

## Writing a file (the routine)

In the sync worktree, every time, in this order:

1. `git pull --rebase`.
2. Edit your file.
3. `git add <file>`, then `git commit -m "<what changed>" -- <file>`. Commit only that file.
4. `git push origin coordinator-sync`.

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

## When something goes wrong

- **Conflict on the pull** (both computers edited the file): stop. Keep both versions in
  the file, each under a clear label (git's `<<<<<<<` markers are fine; during a rebase the
  upper part is the other computer's version and the lower part is this computer's), finish
  the rebase with the file as it is, and make no other edit. Tell the user in one line, with
  the file name. They say which version stands, and the writer then edits it and pushes.
- **Push fails** (offline, no access): keep the local commit, tell the user in one line,
  and push again with the next change.

## Reading it on another computer

- On your first reply of the day, and when the user says they switched computers, run
  `git pull --rebase` in the sync worktree (create the worktree first if this computer has
  none) and read both files before anything else. If `COORDINATOR-STATE.md` is newer than
  the project index's Coordinator state, or that section is missing, use it, and say in
  one line what you took from it. Chat sessions listed in it belong to the other computer.
- The `.open-questions` chat pulls before every edit (step 1 above).

## `OPEN-QUESTIONS.md`

Keep a short header line saying what the file is. If the project's own rules require
frontmatter on docs, follow them. One entry per question. Open ones first, answered ones
below. Ids are short (`Q1`, `Q2`) and never reused.

```text
# Open questions: <project-name>
Questions the user deferred, kept by the .open-questions chat. Synced on the coordinator-sync branch.

## Open
### Q3: <question>
- Asked by: <chat title>
- Date: YYYY-MM-DD
- Status: open

## Answered
### Q1: <question>
- Asked by: <chat title>
- Date: YYYY-MM-DD
- Status: answered
- Answer (YYYY-MM-DD): <answer>
```

`COORDINATOR-STATE.md` starts with a header line (what it is, and the date of its last
update), then the Coordinator state section as is.
