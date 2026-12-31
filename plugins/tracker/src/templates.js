// What a new tracker and a new task begin with; <name> becomes the name. The layout page shows the same texts, and a test compares them.
export const templates = {
  place: {
    'README.md': `# Trackers
Each folder here is a tracker: work that has been agreed to, and where it stands. Start with its \`tasks/index.md\`.
`,
    'AGENTS.md': `# AGENTS.md
- A task is no permission. Before changing anything, offer the work and wait for the yes.
- To write or change a task, follow the \`AGENTS.md\` of its tracker.
- A new tracker: \`crunes run tracker init <name>\`. Without crunes it is a folder whose \`index.md\` begins with \`tracker: <name>\` as front matter, and a line in [index.md](index.md).
`,
    'index.md': `# Trackers

Each folder here is a tracker with work that has been agreed to.
`,
  },
  named: {
    'README.md': `# Tracker: <name>
Work on <name> that has been agreed to. Open tasks are in [tasks/](tasks/index.md), closed ones in [tasks-archive/](tasks-archive/index.md).
`,
    'AGENTS.md': `# AGENTS.md
A task is work the owner has agreed to do. What you only noticed is no task: tell the owner. A task is no permission: offer the work and wait for the yes.

To write one, with crunes:

\`\`\`bash
crunes run tracker task new <name> "a few words" --description "one sentence on how things are when it is done" --tags look <<'END'
What one has to know to do it, with the words it was asked for in.
END
\`\`\`

It prints the new folder. Files that matter go in with it, as often as needed: \`--asset <file>\` for pictures and data, \`--reference <file>\` for what is read. \`--asset "icons/moon.svg=<file>: the new moon"\` gives a file another name and says what it is. \`crunes run tracker task add <name>/<task> --asset <file>\` adds one later. Every file has a line in the task's \`index.md\`; a folder needs only one. A task names nothing outside its folder except web addresses, the code it is about, and other things by their reference.

A reference is the command that reads a thing, written with slashes: \`#tracker/task/<name>/<task>\` is what \`crunes run tracker task read <name>/<task>\` shows, and \`#tracker/comment/<name>/<task>/<comment>\` is a comment. Write it in full, or nobody can open it.

\`TASK.md\` says what was agreed. What happens on the way is said in a comment: a result with its picture, a question, something found beside the work.

\`\`\`bash
crunes run tracker comment new <name>/<task> "a few words" --description "one sentence on what it says" --from <your-name> <<'END'
@owner what you want to say, and what one needs to understand it.
END
\`\`\`

\`@owner\` speaks to the owner and \`@ada\` to Ada. Nobody is woken by it: \`crunes run tracker comment list <name> --for <your-name>\` shows what speaks to you. To answer, comment on the comment: \`<name>/<task>/<comment>\`. When it is settled, whoever asked puts it away with \`crunes run tracker comment archive <name>/<task>/<comment>\`, so that only what is open is left in the lists. A comment is no permission. It is never changed; whoever was wrong writes a new one. What was found beside the work becomes a task of its own only when the owner agrees.

Without crunes, copy the shape of another task: a folder \`tasks/<YYYY-MM-DD-HHMMSSmmm>-<a few words>\` with \`TASK.md\` and an \`index.md\` of its files, and its line in \`tasks/index.md\`. Take the time from the clock, to the millisecond: \`date +%Y-%m-%d-%H%M%S%3N\`.

The \`status\` of a task is one of these:
- \`open\`: agreed to, not begun.
- \`active\`: somebody is at it.
- \`waiting\`: something has to happen first.
- \`review\`: finished, and somebody else has to look at it. Say in a comment what there is to see, with \`@\` and the name. Whoever accepts it closes the task; whoever doesn't makes it \`active\` again and says why in a comment.
- \`done\` or \`dropped\`: closed, in the archive.

The order in \`tasks/index.md\` is the order of work. The tag \`pin\` puts a task on top of the list; keep it for the few that everybody should see first. \`bug\` and \`idea\` say what kind of thing it is. To change a task, edit its files, and its line there when title or description change. A folder is never renamed. \`crunes run tracker task archive <name>/<task>\` closes one as done, with \`--dropped\` as dropped.

\`crunes run tracker task broken <name>\` and \`crunes run tracker task dead <name>\` show what was forgotten.
`,
    'index.md': `---
tracker: <name>
---
# <name>

Work on <name> that has been agreed to.

* [Tasks](tasks/index.md) - What is open, in the order it will be done.
* [Archive](tasks-archive/index.md) - What was done or dropped, and why.
`,
    'tasks/index.md': `# Tasks
`,
    'tasks-archive/index.md': `# Archive
`,
  },
  item: {
    'index.md': `# Files

* [TASK.md](TASK.md) - What it is and where it stands.
`,
  },
}
