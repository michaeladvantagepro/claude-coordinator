# Project rules file section

If the work lives in a repo, keep a short "Coordinator and sub-chats" section in the
project's rules file (CLAUDE.md). Every chat in the repo loads it, including sub-chats in
their worktrees and a replacement coordinator, so the rules don't depend only on briefs.

- At setup and when the user types `/coordinator` in an existing coordinator chat, write
  or update the section without showing a draft or waiting for a yes. Then tell the user
  in a line or two what you wrote or changed. If the work is in a git repo, commit it
  locally and never push. It's a shared file: only you edit it afterwards.
- Change it only when a project setting or a standing chat changes, and log the change in
  the changelog. A plugin update never edits it: the project may be open on more than one
  computer, and edits from each would collide.
- It covers: the project's per-project settings (company and its knowledge base,
  knowledge base output, main branch, where the work lives; see `setup.md`), the
  shared-files list, the standing chats' titles and session IDs, the sub-chat title
  format and types, the "Rules every brief must include" (see `brief-rules.md`), one line
  saying `.claude/coordinator-sync/` belongs to the coordinator and the `.open-questions`
  chat (no one else touches it), and one line saying the coordinator runs `/coordinator`.
- It holds no plugin version and no sync choice. The version is recorded per computer
  (see `staying-current.md`); the sync choice is kept on GitHub (see
  `open-questions-sync.md`). Older sections have a `Coordinator plugin version` line:
  remove it once (see `staying-current.md`).
- Keep the coordinator-only process (combining, handovers, handoff checks) out of it.
- A project with no repo skips this.
