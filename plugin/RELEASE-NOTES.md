# Coordinator plugin release notes

One entry per version, newest first. Each entry is a heading line, `## <version> - <date>`,
followed by a short bulleted list, one change per line, in plain language for a
non-technical reader. (Entries before 0.4.4 are one or two sentences.) The update hook
reads this file, so keep that heading format.

## 0.4.15 - 2026-12-12
- The open-questions chat can save questions again. A Claude desktop app update stopped it from writing where they were kept, so they now live in a `.coordinator-sync` folder at the top of the project.
- Existing questions move there by themselves, once on each computer, with nothing lost. A running open-questions chat is told the new place when the coordinator updates.

## 0.4.14 - 2026-11-30
- Syncing across computers is simpler. A project used on one computer never sets it up. When you open a project on a second computer, the coordinator asks once whether to save open questions and notes to GitHub, and every computer then follows that one choice.
- Each question is saved on its own, with its full context, so two computers adding questions never clash. You're asked only when both computers changed the same question differently.
- A plugin update no longer edits the project's CLAUDE.md. Each computer keeps its own record of the version it applied, so updating on two computers no longer causes a conflict.
- If a project already keeps open questions in a document, the coordinator asks once whether to move them in, in full.
- Normally all you see is: "Open questions are saved to GitHub and available on all your computers."

## 0.4.13 - 2026-11-30
- Syncing open questions no longer needs your approval each time. On each computer, the coordinator offers once to allow that one push (`git push origin coordinator-sync`); every other push still asks. If an approval box does appear, it says the push is open questions only.
- Two computers adding questions at the same time no longer collide. New questions get ids from the date and time, each question is one line, and additions from both sides are kept automatically. Only two different answers to the same question stop and ask you.

## 0.4.12 - 2026-11-30
- Open questions are now kept in a file, `OPEN-QUESTIONS.md`, that syncs across your computers through GitHub, so they're on whichever machine you use. A copy of the coordinator's current state goes with it.
- Both files live on their own branch, `coordinator-sync`, which is pushed automatically. Nothing on it can deploy, and your main branch still pushes only when you say so.
- On a new computer, the coordinator reads both files on its first reply of the day. Projects without a GitHub copy keep the file locally, and the coordinator tells you once that it won't sync.

## 0.4.11 - 2026-11-28
- Each change in the changelog is now its own bullet point, in the changelog file and in the .changelog chat, so changes sent together no longer run into one paragraph.
- When a coordinator updates, it turns its existing changelog lines into bullets.

## 0.4.10 - 2026-11-28
- In a knowledge base that uses access labels, Knowledge chats now state each article's label (who can read it), say why, and ask you before writing it. Ask and they list the labels and recommend one.
- An article is never made public on the internet (`external`) without your clear yes, and combining stops if an article's label is missing or unknown.
- Knowledge bases without access labels see no change.

## 0.4.9 - 2026-11-27
- Before a chat is marked DONE, the coordinator sends it a short closing note, so the chat's last line says what happened and ends with "Nothing more to do here." You can tell at a glance that the coordinator got its report.
- A chat is marked DONE only when nothing is left for it to do. Deploys and other steps the coordinator handles itself don't keep a chat open.

## 0.4.8 - 2026-11-27
- The coordinator now keeps its "Coordinator state" notes current all the time and saves them locally, so a compaction or handoff can't lose what's running or waiting.
- It asks about pushing only when the repo has a remote, once at the end of a combine. With no remote, it never mentions pushing.
- Finished chats are archived automatically 10 days after they're marked DONE. The coordinator leaves a note in its reply, and you can unarchive any of them from the sidebar.

## 0.4.7 - 2026-11-27
- Coordinators no longer ask whether they may start sub-chats. They just start them.
- If a chat can't be started (for example over Remote Control), the coordinator says so and writes a brief for you to paste.

## 0.4.6 - 2026-11-24
- New article guide: article types, section layouts, step style, red-annotated images, frontmatter and a review checklist.
- Knowledge chats follow it wherever a knowledge base's own guide is silent.
- Combining now runs a must-fix and nice-to-fix checklist on articles.
- A knowledge base with no authoring guide is offered one at setup or when you type /coordinator.

## 0.4.5 - 2026-11-24
- Fixed: a coordinator could miss an update when another chat in the same project folder got the first message of the day.
- Each chat is now told about an update on its own, at most once a day, until the coordinator has applied it.

## 0.4.4 - 2026-11-24
- Updates now apply on their own: the coordinator updates its rules on your next message and leaves a short note listing what changed.
- It no longer asks before updating. It only asks a question when an update adds a new setting, and only once.
- Saving the coordinator section of a project's rules file no longer waits for a yes. You get a line saying what changed.
- Release notes are now short bullet lists.

## 0.4.3 - 2026-11-24
Knowledge chats now say where things are on a page and attach annotated screenshots with a plain backup. Chats ask you questions directly, and .open-questions only holds the ones you defer, with a live count in its title.

## 0.4.2 - 2026-11-19
When a chat's context is almost full, coordinators and sub-chats now offer /squish first, so the same chat keeps going after a /compact. Starting a new chat is still there if squish isn't installed or you prefer it.

## 0.4.1 - 2026-11-19
Coordinators insist on a project name before setting anything up, and sub-chats now hand their work back to the coordinator automatically. Finished chats show their completion date and time in the title, and the update check stays silent on computers without Node.

## 0.4.0 - 2026-11-20
Coordinators ask for the project name first; standing chats are titled .changelog #<project> and .open-questions #<project> and explain themselves; coordinators now tell you when the plugin updates.

## 0.2.0 - 2026-11-20
Coordinators create their changelog and open-questions chats automatically.

## 0.1.0 - 2026-11-20
First version: /coordinator sets up or updates a coordinator chat, with your own settings file, sub-chat briefs, handovers and company knowledge-base routing.
