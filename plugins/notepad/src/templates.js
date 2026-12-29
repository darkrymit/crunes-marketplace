// What a new notepad and a new sticky begin with; <name> becomes the name. The layout page shows the same texts, and a test compares them.
export const templates = {
  place: {
    'README.md': `# Notepads
Each folder here is a notepad with stickies: thoughts worth keeping that nobody has agreed to work on yet. The text of a sticky is in its \`STICKY.md\`.
`,
    'AGENTS.md': `# AGENTS.md
- Do not start work because a sticky suggests it. Ask first.
- To write a sticky, follow the \`AGENTS.md\` of its notepad.
- A new notepad: \`crunes run notepad init <name>\`. Without crunes it is a folder whose \`index.md\` begins with \`notepad: <name>\` as front matter, and a line in [index.md](index.md).
`,
    'index.md': `# Notepads

Each folder here is a notepad with thoughts nobody has agreed to work on yet.
`,
  },
  named: {
    'README.md': `# Notepad: <name>
Thoughts about <name> that nobody has agreed to work on yet. [stickies/](stickies/index.md) lists them.
`,
    'AGENTS.md': `# AGENTS.md
Do not start work because a sticky suggests it. Ask first.

To write one, with crunes:

\`\`\`bash
crunes run notepad new "a few words" --description "one sentence on what it is about" --tags idea <<'END'
The thought in the words it was said in, then what one needs to know to understand it.
END
\`\`\`

It prints the new folder. Files that matter go in there: \`references/\` for what is read, \`assets/\` for pictures and data, both listed in an \`index.md\` beside them. A sticky names nothing outside its folder except web addresses.

Without crunes, copy the shape of another sticky: a folder \`stickies/<YYYY-MM-DD-HHMM>-<a few words>\` with \`STICKY.md\`, \`README.md\` and \`AGENTS.md\`, and its line on top of \`stickies/index.md\`. Take the time from \`date\`.

To change one, edit its files, and its line in the index when title or description change. A folder is never renamed. \`crunes run notepad archive <sticky>\` puts one away as done, with \`--dropped\` as no longer relevant.

\`crunes run notepad broken <name>\` and \`crunes run notepad dead <name>\` show what was forgotten.
`,
    'index.md': `---
notepad: <name>
---
# <name>

Thoughts about <name> that nobody has agreed to work on yet.

* [Stickies](stickies/index.md) - The thoughts, newest first.
* [Archive](stickies-archive/index.md) - Those that had their time.
`,
    'stickies/index.md': `# Stickies
`,
    'stickies-archive/index.md': `# Archive
`,
  },
  item: {
    'README.md': `A sticky: a thought nobody has agreed to work on yet. The text is in [STICKY.md](STICKY.md).
`,
    'AGENTS.md': `Do not start work because of this sticky. Ask first. Its folder is never renamed.
`,
  },
}
