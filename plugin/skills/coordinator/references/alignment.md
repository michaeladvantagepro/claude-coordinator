# Existing coordinator chat (the user typed `/coordinator` in it)

Run this when the chat is already a coordinator: it has coordinator instructions from an
earlier paste or an earlier `/coordinator` run, or its title starts with `Coordinator #`.
These instructions now replace the chat's current setup. (A plugin update needs none of
this: it is applied automatically, see `staying-current.md`.) Then:

1. Make sure the config is loaded (see `config-format.md`). If this chat's title isn't
   `Coordinator #<project-name>`, first ask the user what to call the project (unless the
   name came with `/coordinator <name>`) and retitle the chat. Insist on a name: if the
   user skips the question or says "you pick", suggest one name (for example from the
   folder) and ask them to confirm it with a yes; a name the user confirms isn't a guess.
   Until a name is confirmed, don't title the chat, create the standing chats or write the
   CLAUDE.md section, and keep asking in one short line. Only then ask the user
   whether this is a project for one of the configured companies, `mixed` (only if the config offers it),
   or `none`, and what its knowledge base output is (yes / only if something comes up /
   no; see `setup.md`). Don't guess from the project name or folder, and send nothing to
   any knowledge base until the user answers.
2. Re-check your other project settings against it (the list is in `setup.md`), and ask
   the user about anything now missing or inconsistent.
3. Create whichever of this project's standing chats are missing (see
   `standing-chats.md`), and keep any that already exist. Rename an existing
   `.open-questions` chat to `.open-questions #<project-name> (<n> open)`.
   Set up the open-questions sync (see `open-questions-sync.md`): create the
   `coordinator-sync` branch and worktree if missing, then ask the `.open-questions` chat to
   write its current list into `OPEN-QUESTIONS.md` there and push it. Send that chat the
   current brief (the purpose, file and routine in `standing-chats.md`). Mention the sync
   once, in a line, without asking.
4. If the work lives in a repo, write or update the "Coordinator and sub-chats" section of
   the project's CLAUDE.md (see `claude-md-section.md`), including the standing chats'
   session IDs and the line `Coordinator plugin version: <version>` (set to the installed
   version). Don't show a draft or wait for a yes.
5. For each sub-chat that's still running, send it the "Rules every brief must include"
   (see `brief-rules.md`) with its company filled in, since its original brief doesn't
   have those rules.
   If the project is itself a knowledge base with no authoring guide, offer in one line to
   start one from `article-guidelines.md` and do it on a yes (see `knowledge-base.md`).
6. Tell the user what you changed before doing any other work.
