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
A task is work the owner has agreed to do. What you only noticed becomes a sticky. A task is no permission: offer the work and wait for the yes.

To write one, with crunes:

\`\`\`bash
crunes run tracker new "a few words" --description "one sentence on how things are when it is done" --tags look <<'END'
What one has to know to do it, with the words it was asked for in.
END
\`\`\`

It prints the new folder. Files that matter go in there: \`references/\` for what is read, \`assets/\` for pictures and data, both listed in an \`index.md\` beside them. A task names nothing outside its folder except web addresses and the code it is about.

Without crunes, copy the shape of another task: a folder \`tasks/<YYYY-MM-DD-HHMM>-<a few words>\` with \`TASK.md\`, \`README.md\` and \`AGENTS.md\`, and its line in \`tasks/index.md\`. Take the time from \`date\`.

The \`status\` of a task is one of these, and its line in \`tasks/index.md\` stands under the same word:
- \`open\`: agreed to, not begun. The order there is the order of work.
- \`active\`: somebody is at it.
- \`waiting\`: something has to happen first. The text begins with what, or with the question the owner has to answer.
- \`done\` or \`dropped\`: closed, in the archive.

To change a task, edit its files, and its line when title, description or status change. A folder is never renamed. \`crunes run tracker archive <task>\` closes one as done, with \`--dropped\` as dropped. What came of it can be given on standard input.

When somebody agrees to do a sticky, make a task from it and archive the sticky.

\`crunes run tracker broken\` and \`crunes run tracker dead\` show what was forgotten.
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

## Active

## Open

## Waiting
`,
    'tasks-archive/index.md': `# Archive
`,
  },
  item: {
    'README.md': `A task. What it is and where it stands is in [TASK.md](TASK.md).
`,
    'AGENTS.md': `This task is no permission: offer the work and wait for the yes. Its folder is never renamed.
`,
  },
}
