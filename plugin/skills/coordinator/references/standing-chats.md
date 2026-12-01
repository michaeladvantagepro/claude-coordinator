# Standing chats (never finished)

Every coordinator has exactly one of each, as its own sub-chats, for the life of the
project: `.changelog #<project-name>` and `.open-questions #<project-name> (<n> open)`
(created as `(0 open)`).

- Create both automatically at setup, without asking, before writing the CLAUDE.md
  section, so their session IDs go into it. On an update or an existing chat, create whichever is
  missing and keep any that exist. A replacement coordinator (context full) takes over the
  existing pair and never creates new ones.
- Build, Knowledge and Planning chats never get their own; they use the coordinator's.
- Record both session IDs in the project index and in the CLAUDE.md coordinator section.
- Each one's brief starts with a short description of its purpose, and the chat states
  that description in its first reply, so the user can see what the chat is for. The brief
  also says where the chat's permanent record lives, with a clickable link to the file
  (full path):
  - `.changelog`: the project's change-log file. You write the file; the chat echoes the
    bullets.
  - `.open-questions`: `OPEN-QUESTIONS.md`, which this chat writes itself and which syncs
    across computers on the `coordinator-sync` branch (see `open-questions-sync.md`).
    With no project folder, it says the questions live only in that chat.
- `.changelog` runs on a small model at low effort, since it only echoes. `.open-questions`
  runs on a mid-level model at low effort, since grouping questions takes a little
  judgment.
- If the user's message reaches you over Remote Control, you can't start them. Say so in
  one line, and create them as soon as the user's next message comes from the desktop app.

- **`.open-questions`:** a holding place only, for questions the user can't answer now
  or is unsure about. Chats never guess. They ask the user directly in their own chat
  first, and send a question here (through you or straight to this chat) only when the
  user defers or isn't sure, then carry on with what they can confirm. Before a sub-chat
  hands back, it re-asks the user any of its questions still open; the user may leave
  them open. In articles, questions left open become known gaps, and they also stay
  here. This chat collects and groups the questions by who should answer them. When a
  batch of answers is ready, it hands the batch to you automatically instead of asking
  the user. It is the only writer of `OPEN-QUESTIONS.md`, the second exception to "only
  the coordinator edits shared files", and after every change it pulls, edits, commits
  only that file and pushes (see `open-questions-sync.md`).
- **Live count in the title:** the chat is titled `.open-questions #<project-name> (<n>
  open)`. It keeps the count current by renaming itself whenever the count changes. This
  is the one exception to "sub-chats never rename themselves". On an update or an existing chat, rename an
  existing `.open-questions` chat to this form.
- **`.changelog`:** after every save, commit or merge to the main copy, send it one bullet
  per change: `- YYYY-MM-DD #<area> <what changed> (<commit id, if any>)`. Write the same
  bullets in the change-log file. Bullets keep each change apart when chat shows them.
  Agree the area tags with the user (for example #content, #app, #repo for setup and
  rules). It echoes the bullets exactly as sent, one per line, and nothing else. A chat
  briefed with "one line per change" does the same.

## Brief templates

Start each brief like this, then add the usual brief rules (see `brief-rules.md`).

`.changelog #<project-name>`:

> Purpose: you keep the running change log for <project-name>. I send you one bullet per
> change; you echo each bullet exactly as sent, one per line, and nothing else.
> Permanent record: [<file name>](<full path to the change-log file>). The coordinator
> writes that file; you only echo the bullets.
> In your first reply, state this purpose in a sentence or two.

`.open-questions #<project-name>`:

> Purpose: you are a holding place for open questions for <project-name> that the user
> can't answer now or is unsure about, grouped by who should answer them.
> Keep a live count in your title: `.open-questions #<project-name> (<n> open)`. Rename
> yourself whenever the count changes. You are the one chat allowed to rename itself.
> Permanent record: [OPEN-QUESTIONS.md](<full path: `<project folder>/.claude/coordinator-sync/OPEN-QUESTIONS.md`>).
> You are its only writer; never edit `COORDINATOR-STATE.md`. Keep one line per question
> (id, the question, which chat asked it, the date, open or answered, and the answer
> with its date), open ones first. Give each new question an id built from the local date
> and time to the minute, like `Q-20261130-2145` (add `-2` if it exists); keep older `Q1`
> ids. After every change, work in that worktree only: `git pull --rebase`, reread the
> file, edit it, `git commit -m "<what changed>" -- OPEN-QUESTIONS.md`, then push: set the
> working directory to that worktree first, then run exactly
> `git push origin coordinator-sync` as its own command, never chained or with other
> words. If the tool asks for a description, use "Sync open questions and coordinator
> notes only: coordinator-sync branch, no project files, no deploy". Push only that
> branch. If the pull conflicts, or after a pull an id appears twice or an older
> multi-line entry has a repeated `Status` or `Answer` line, keep both versions in the
> file, clearly marked, make no other edit and tell the user in one line. If the push
> fails, keep the commit, tell the user in one line and retry on the next change. Never
> force-push. *(If the project has no git remote, write instead: "The file is
> `<project folder>/OPEN-QUESTIONS.md`; edit it in place, there is nothing to pull
> or push." With no project folder: "The questions live only in this chat.")*
> In your first reply, state this purpose in a sentence or two.
