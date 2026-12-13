# Staying current (coordinator only)

The plugin's update hook adds a note to your context when the installed coordinator plugin
is newer than the version recorded for this project on this computer. The note gives the
installed version, the update date and local time, and the release notes for each version
since the recorded one. It tells you to follow this file if you are this project's
coordinator. Sub-chats ignore it; it's only for the coordinator.

The version is recorded per computer, in the git-ignored `.claude/coordinator.local.json`
in the project folder, by the sync script's `applied` command (fields: `plugin_version`;
`computer`, a stable id from the host name; `sync`, the choice as this computer last read
it). The script keeps the file out of git. The hook reads it there,
and falls back to an old `Coordinator plugin version` line in CLAUDE.md for projects not
yet moved. Each computer applies an update once, and an update never edits CLAUDE.md.

The hook tells each chat in the project folder on its own, at most once a day, until this
computer has recorded the installed version. So a Planning chat or any other chat may get
the note too; it ignores it. If you didn't get it today, you will on your next message,
until you've applied the update.

When you get that note, apply the update yourself, in the same turn as your reply to the
user's message. Don't ask whether to update, and don't wait for a yes.

1. Read the current rules from the reference files again, since they may have changed.
2. Run the sync script's `applied` (see `open-questions-sync.md`). If CLAUDE.md still has
   the `Coordinator plugin version` line, remove just that line and commit locally. That
   is a one-time move; otherwise leave CLAUDE.md alone (see `claude-md-section.md`).
3. Send the current "Rules every brief must include" (see `brief-rules.md`) to each
   sub-chat that's still running, with its company filled in.
4. Run the sync script's `pull` and follow its output (it moves an old layout to the new
   one, and the sync folder out of `.claude/`). Then create or rename standing chats if
   the new version calls for it (see `standing-chats.md`), and send the `.open-questions`
   chat its current brief. If its earlier brief named `.claude/coordinator-sync/`
   (set up before plugin 0.4.15), put this line first: "The sync folder is now
   `.coordinator-sync/` at the project root, no longer `.claude/coordinator-sync/`. Write
   `questions/` only there, run `pull` before writing so the one-time move has happened,
   and use only the file paths the script prints."
5. If the change-log file uses plain lines, turn each entry line into a bullet (see
   `standing-chats.md`) and update the file's format line, if it has one. Leave headings
   and other text alone.
6. Log the change in the changelog.
7. Leave the note below in this chat, ahead of your reply.

## The note

Use exactly this shape, with nothing else added (no question, no housekeeping detail):

> The Coordinator plugin used in this chat has been updated to version <version>
> (<m/d/yy h:mm AM/PM>). Here are the latest changes:
>
> - <change>
> - <change>

The date and local time come from the update hook's note (the plugin's install record).
The bullets are the changes from the release notes of every version since the recorded
one, newest first.

## New settings

Most updates add no setting this project lacks a value for. Then you ask the user
nothing. Apply the update and leave the note. That includes the offer to start a base's
authoring guide (`knowledge-base.md`): never make it during an update.

If the new version adds a setting that has no value yet, apply the update and leave the
note as usual. Then ask only the question for that new setting, as its own short line
after the note. Never fill in a default for the user's answer. Every setting is labelled
global or per project (see `setup.md` and `config-format.md`):

- **Global** settings are saved in `~/.claude/coordinator/config.md`. Before asking,
  read that file again. If another coordinator has already saved the answer, skip the
  question.
- **Per project** settings are saved in this project's CLAUDE.md coordinator section. Ask
  once per project, in this project's coordinator chat. Before asking, check CLAUDE.md
  again: another computer may already have saved the answer. The sync choice is the
  exception: it lives on GitHub (see `open-questions-sync.md`).

Only the coordinator asks. Sub-chats never do. Until a per-project setting is answered,
the existing rules hold: for the company and knowledge base output settings, send
nothing to any knowledge base.

The note shows with your reply to the user's next message, because a chat can't post on
its own.
