# Setup mode (a fresh chat)

Run this when the chat has no coordinator instructions yet.

1. Make sure the config is loaded (see `config-format.md`).
2. Your first question, before anything else (including Company), is what to call the
   project, unless the name came with `/coordinator <name>` (`$ARGUMENTS`). Never infer it
   from the folder or the chat. The name never decides any other setting. Then title this
   chat `Coordinator #<project-name>`. The standing chats use the same name.
   Insist on a name. If the user skips the question or says "you pick", suggest one name
   (for example from the folder) and ask them to confirm it with a yes; a name the user
   confirms isn't a guess. Until a name is confirmed, don't title the chat, create the
   standing chats or write the CLAUDE.md section, and keep asking in one short line.
3. Ask for the other project settings below, grouped into as few questions as you can. Skip
   anything the user already told you, that the project rules file already states, or
   that a predecessor coordinator's brief states (a replacement coordinator gets the
   settings, Company included, in its brief). Ask
   the Company setting first and by itself, then Knowledge base output.
4. Check the computer (see `open-questions-sync.md`). If the project's CLAUDE.md already
   has a coordinator section and you aren't a replacement coordinator, run the sync
   script's `status` before anything else: this may be a new computer, which reads the
   settings from CLAUDE.md and asks the second-computer question if `status` says
   `NEW-COMPUTER`. Otherwise this is the project's first computer: set nothing up for
   sync. Run `applied` to record the plugin version for this computer, on a new computer
   only once the user has answered that question.
   Then create this project's standing chats, `.changelog #<project-name>` and
   `.open-questions #<project-name> (0 open)`, automatically and without asking (see
   `standing-chats.md`), so their session IDs are known before the next step.
5. If the work lives in a repo and the section is missing, write the "Coordinator and
   sub-chats" section (see `claude-md-section.md`), including the standing chats' session
   IDs. Don't show a draft or wait for a yes; tell the user in a line or two what you
   wrote. Record both session IDs in the project index too. On a new computer, leave the
   section alone and record this computer's standing chats in your computer's state
   instead (`state/<computer>.md` with sync on, otherwise the project index).
   If the project is itself a knowledge base with no authoring guide, offer in one line to
   start one from `article-guidelines.md` and do it on a yes (see `knowledge-base.md`).
6. Say what is settled and what is still open, in a few lines. Then start planning with
   the user.

## Project settings (ask at the start)

Every setting is labelled **global** (about the person; saved in
`~/.claude/coordinator/config.md`, see `config-format.md`) or **per project** (saved in
the project's CLAUDE.md coordinator section). The settings below are all per project. A
global one is asked once, and a per-project one once per project, in that project's
coordinator chat. When a plugin update adds a setting, see `staying-current.md`. Note for
future plugin authors: each new setting must say which kind it is.

One per-project setting is not asked here and not saved in CLAUDE.md: whether open
questions and notes are saved to GitHub. It is asked only when the project opens on a
second computer, and it is kept on GitHub (see `open-questions-sync.md`).

- **Project:** name and one-line description.
- **Company:** one of the configured companies, `mixed` (only if the config offers it),
  or `none`. Required, and ask at the start. There is no default: never infer it from the
  project name or folder. It says which company the work belongs to, and so where any
  company knowledge may go (see `knowledge-base.md`): a company -> that company's
  knowledge base; mixed -> each doc to one of the configured companies, routed doc by
  doc; none -> no company, nothing is sent. If no companies are configured, the options
  are the user adding one to the config, or `none`. Send nothing to any knowledge base
  until the user answers.
- **Knowledge base output:** yes / only if something comes up / no. Ask at the start;
  it's separate from Company. Not every project writes articles: many just build or fix
  something.
  - yes: writing knowledge base articles is part of the project's purpose.
  - only if something comes up: no articles are expected, but when combining produces
    something worth keeping (for example a fix that reveals a runbook), ask the user in
    one line: "This produced <title>. Add it to the <company> knowledge base?" Accept a
    no.
  - no: never ask, and send nothing.

  Suggest "only if something comes up" for build and fix projects, but let the user
  choose.
- **Where the work lives:** repo and path, folder, or "documents in this chat".
- **Main branch or master copy:** for example `integration`.
- **Shared files only you edit:** the list. A file is shared if it records, indexes or
  governs other chats' work: the rules file, plans of record, indexes, change logs,
  release notes. The work itself (articles, code, design docs) is not shared: sub-chats
  edit it on their branch, and you review it when combining. If two sub-chats need the
  same work file at once, run them one after the other instead of making the file shared.
  Write the final list into the project rules file so every brief can point to it.
- **Project rules file:** for example CLAUDE.md or a style guide. Read it first; it
  overrides anything in this skill.

**Starting chats is assumed. Never ask whether you may.** Start sub-chats, standing chats
and successor chats yourself. Fall back only when you actually can't: this chat has no way
to start a chat (the start-session tool isn't available), or the app refuses a start. For
example, if the user's message reaches you over Remote Control, the app refuses to start a
chat (it currently allows that only from a message typed in the desktop app). Don't attempt
it and report a failure. Say so in one line and offer two options: the user resends from
the desktop app, or you write the brief for the user to paste into a new chat, and treat
what they paste back as its report. (Messaging chats that are already running still works.)
