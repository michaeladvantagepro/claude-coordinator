# Open questions and notes across computers

The plugin's sync script does all the git work. Run it with the Bash tool, from the project
folder, exactly as `node ~/.claude/coordinator/sync.js <command>`: nothing before it, no
other command chained to it. (The plugin keeps that path current across updates.) Read its
output and act on the keywords below. Never run git on the sync folder yourself.

## Where things live

- Each question is its own file in `.coordinator-sync/questions/` (format below).
  The script makes the readable list, `.coordinator-sync/OPEN-QUESTIONS.md`. Never
  edit the list.
- The folder is at the project root, not under `.claude/`: the `.open-questions` chat
  shares your folder, and a chat that shares another chat's folder can't edit `.claude/`.
  Up to plugin 0.4.14 it was `.claude/coordinator-sync/`; the script moves it, once per
  computer.
- The `.open-questions` chat writes only `questions/`. You write only `state/`. Nothing in
  the folder ever goes on main, and other sub-chats never touch it.
- **Sync off or not set up:** the folder stays on this computer. Coordinator state stays
  in the project index (see `handovers.md`).
- **Sync on:** the folder is saved to GitHub, and Coordinator state lives only there:
  `state/shared.md` (decisions, next steps, what waits on the user; change it only right
  after a `pull`) and `state/<computer>.md` (the chats running on this computer; only this
  computer writes it). The project index keeps one line instead of the section:
  "Coordinator state: saved with the open questions on GitHub; ask the coordinator."

## Commands

- `pull`: on your first reply of the day, when the user says they switched computers, and
  before you read or change anything in the folder. Joins silently if the project chose
  sync on, and moves an old layout to the new one.
- `save "<what changed>"`: after every change in the folder.
- `new [--count <n>]`: ids and file paths for new questions.
- `list [--open]`: the list, counts first.
- `status`: a read-only check.
- `on` / `off`: record the project's choice (see below). `--change` only when the user
  asks to change a choice already made.
- `resolve <id> this|other`, `import <file>`, `applied`, `allow`: see below.

## One choice per project, read from GitHub

- A project open on one computer never sets sync up.
- **A new computer:** the project's CLAUDE.md has a coordinator section, this computer
  has no `.claude/coordinator.local.json`, and this chat is not an existing coordinator or
  its replacement. `status` then prints `NEW-COMPUTER` unless GitHub already has a choice.
  Run it before `applied`, because `applied` creates that file.
  - GitHub says on: `pull` joins silently. GitHub says off: respect it.
  - No choice yet: ask once, "This project is now open on a second computer. Save open
    questions and notes to GitHub so both computers see them?" Yes: run `on`, then `allow`
    (the yes covers it). No: run `off`.
- `REMOTE-SAYS`: GitHub already holds a different choice. Follow it; never decide
  differently.
- After `on`, `JOINED` or `MIGRATED`, tell the user only: "Open questions are saved to
  GitHub and available on all your computers." Never mention branches, worktrees, merge
  settings or permission rules to the user.
- **Moving the state when sync turns on** (after `on`, `JOINED` or `MIGRATED`): if
  `state/shared.md` is missing, write it from the index's Coordinator state; if it
  exists, add anything newer from your index. Write this computer's running chats into
  `state/<computer>.md`, then `save`. Only the computer whose `on` printed "started
  saving", or whose `pull` printed `MIGRATED`, replaces the index section with the
  one-line pointer and commits locally. Others leave the index alone; the change reaches
  them with main. If pulling main conflicts on that section, keep the pointer line.

## Running the script without an approval box (once per computer)

One allow rule, `Bash(node ~/.claude/coordinator/sync.js *)`, lets the script run without
an approval box; `allow` adds exactly that rule to the user's settings and removes the old
`Bash(git push origin coordinator-sync)`. Record the answer as `sync_allow_rule` in the
config (see `config-format.md`).
- The yes to the second-computer question covers it on that computer.
- On a computer that starts syncing without that yes, ask once, in plain words: "Save open
  questions to GitHub from this computer without asking each time?" Yes: `allow`. No:
  record `declined` and never ask again here.
- Never add the rule without a yes.

## Output that needs you

- `CONFLICT <id>`: both computers changed the same question. Read both files it names,
  show the user both versions and ask which stands, then `resolve <id> other` or
  `resolve <id> this`. This is the only interruption.
- `STATE-CONFLICT`: combine the two versions of the shared state yourself, delete the
  `.conflict.md` file, then `save`.
- `NOT-SENT` or `OFFLINE`: saved on this computer; it goes out with the next save. Tell
  the user once, in one line, only if it keeps happening.
- `MOVED`: the script moved the folder out of `.claude/` on this computer. If the
  `.open-questions` chat hasn't had the new path yet, send it the line in
  `staying-current.md` (step 4).
- `MOVE-LATER`: the move failed this time (often a file open in it); the old folder still
  works and the next run tries again. Tell the user once, in one line, only if it keeps
  happening.
- `BUSY`: run it again. `ERROR`: tell the user in one plain line; don't work around it.

## Question files

Never shorten a question or its context.

```text
---
id: <id from new>
status: open
asked_by: <chat title>
asked_on: YYYY-MM-DD
answered_on:
---

## Question

<the full question>

## Context

<why it came up, the options, what waits on it>

## Answer

<when answered: the answer; set status: answered and answered_on>
```

## A project that already keeps open questions in a document

Ask once: "This project keeps open questions in <file>. Move them into the saved list? The
original stays until you say to remove it." On a yes, run `import <file> --by "<your chat
title>"`, then check every question arrived with its full text and context. Write anything
missing by hand (`new`, one file each, in full), then `save`. Keep the original until the
user says to remove it.

## Pushing

The script pushes only its own branch, never forced, through the project's existing
remote and credentials. Running it needs no ask: it is the one exception to "ask before
pushing", and it never covers main or any other branch. If it can't push with the
project's own setup, it keeps the work and says so; never try another account or method.
