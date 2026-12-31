// What a new workspace and a new session begin with; <name> becomes the name. The layout page shows the same texts, and a test compares them.
export const templates = {
  place: {
    'README.md': `# Workspaces
Each folder here is a workspace: where work on a project happens, in git worktrees and in sessions.
`,
    'AGENTS.md': `# AGENTS.md
- To make a worktree or a session, follow the \`AGENTS.md\` of its workspace.
- A new workspace: \`crunes run workspace init <name>\`. Without crunes it is a folder whose \`index.md\` begins with \`workspace: <name>\` as front matter, and a line in [index.md](index.md).
`,
    'index.md': `# Workspaces

Each folder here is a workspace, where work on a project happens.
`,
  },
  named: {
    'README.md': `# Workspace: <name>
Where work on <name> happens. [worktrees/](worktrees/index.md) holds copies of the code, each on a branch of its own. [sessions/](sessions/index.md) holds what belongs to a piece of work and not into the code. What had its time is in the archives beside them.
`,
    'AGENTS.md': `# AGENTS.md
A worktree is a second copy of the code on its own branch, so that two pieces of work do not get into each other's way. Change code there and not here.

\`\`\`bash
crunes run workspace worktree new <name> fix-timers --description "one sentence on what it is for"
crunes run workspace worktree list <name>
\`\`\`

- The name is also that of the branch, unless \`--branch\` says another. A branch that is there already is continued.
- \`--repo <folder>\` takes a repository inside this project instead of the project itself.
- \`crunes run workspace worktree archive <name>/<worktree>\` puts one aside with everything unsaved in it. \`remove\` deletes it and stops when something in it is saved nowhere else.
- Put no notes into a worktree. They would become part of the code.

A session is the folder of one piece of work: what it is about, and every note and file that comes up on the way.

\`\`\`bash
crunes run workspace session new <name> "a few words" --description "one sentence on what it is about" <<'END'
What is to come out of it, and what one has to know to go on with it.
END
\`\`\`

It prints the new folder. Files come along with \`--asset <file>\` for pictures and data and \`--reference <file>\` for what is read, as often as needed; \`crunes run workspace session add <name>/<session> --asset <file>\` adds one later. These have a line in the session's \`index.md\`. Any other folder in a session is free.

A reference is the command that reads a thing, written with slashes: \`#workspace/session/<name>/<session>\` is what \`crunes run workspace session read <name>/<session>\` shows. Things of other tools are named the same way. Say in the session which piece of work it belongs to, with its reference in full. The tag \`pin\` puts a session on top of the list; keep it for the few that everybody should see first.

To change a session, edit its files, and its line in \`sessions/index.md\` when title or description change. A folder is never renamed. \`crunes run workspace session archive <name>/<session>\` closes one as done, with \`--dropped\` as dropped.

Without crunes, copy the shape of another session: a folder \`sessions/<YYYY-MM-DD-HHMMSSmmm>-<a few words>\` with \`SESSION.md\` and an \`index.md\` of its files, and its line on top of \`sessions/index.md\`. Take the time from the clock, to the millisecond: \`date +%Y-%m-%d-%H%M%S%3N\`.

\`crunes run workspace worktree dead <name>\` and \`crunes run workspace session dead <name>\` show what was forgotten, and \`broken\` instead of \`dead\` what is missing.
`,
    'index.md': `---
workspace: <name>
---
# <name>

Where work on <name> happens.

* [Worktrees](worktrees/index.md) - Copies of the code, each on its own branch.
* [Archived worktrees](worktrees-archive/index.md) - Those put aside, with everything in them.
* [Sessions](sessions/index.md) - Pieces of work, the newest first.
* [Archived sessions](sessions-archive/index.md) - Those that are closed.
`,
    'worktrees/index.md': `# Worktrees
`,
    'worktrees-archive/index.md': `# Archive
`,
    'sessions/index.md': `# Sessions
`,
    'sessions-archive/index.md': `# Archive
`,
  },
  item: {
    'index.md': `# Files

* [SESSION.md](SESSION.md) - What it is about and where it stands.
`,
  },
}
