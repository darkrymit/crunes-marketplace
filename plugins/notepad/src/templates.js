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
crunes run notepad sticky new <name> "a few words" --description "one sentence on what it is about" --tags idea <<'END'
The thought in the words it was said in, then what one needs to know to understand it.
END
\`\`\`

It prints the new folder. Files that matter go in with it, as often as needed: \`--asset <file>\` for pictures and data, \`--reference <file>\` for what is read. \`--asset "icons/moon.svg=<file>: the new moon"\` gives a file another name and says what it is. \`crunes run notepad sticky add <name>/<sticky> --asset <file>\` adds one later. Every file has a line in the sticky's \`index.md\`; a folder needs only one. A sticky names nothing outside its folder except web addresses and other things by their reference.

A reference is the command that reads a thing, written with slashes: \`#notepad/sticky/<name>/<sticky>\` is what \`crunes run notepad sticky read <name>/<sticky>\` shows. Things of other tools are named the same way. Write it in full, or nobody can open it. Tell in the sticky what matters of the other thing, because a reader should not have to open it.

The tag \`pin\` puts a sticky on top of the list; keep it for the few that everybody should see first. \`bug\` and \`idea\` say what kind of thing it is.

Without crunes, copy the shape of another sticky: a folder \`stickies/<YYYY-MM-DD-HHMMSSmmm>-<a few words>\` with \`STICKY.md\` and an \`index.md\` of its files, and its line on top of \`stickies/index.md\`. Take the time from the clock, to the millisecond: \`date +%Y-%m-%d-%H%M%S%3N\`.

To change one, edit its files, and its line in the index when title or description change. A folder is never renamed. \`crunes run notepad sticky archive <name>/<sticky>\` puts one away as done, with \`--dropped\` as no longer relevant.

\`crunes run notepad sticky broken <name>\` and \`crunes run notepad sticky dead <name>\` show what was forgotten.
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
    'index.md': `# Files

* [STICKY.md](STICKY.md) - The thought.
`,
  },
}
