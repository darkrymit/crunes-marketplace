# Crunes Marketplace

The official marketplace for Crunes: plugins, which give you runes, and libraries, which your runes import.

## Installation

Add this entire repository as a marketplace:

```bash
crunes marketplace add darkrymit/crunes-marketplace
```

Install **global tools** once (available in every directory):

```bash
crunes plugin install crunes@token -g
```

Install **project plugins** inside a specific repository:

```bash
crunes plugin install crunes@knowledge-base
```

Install **libraries** for the runes you write:

```bash
crunes library install crunes@db
```

## Global Tools (`-g`)

| Plugin | What it does |
|---|---|
| [`token`](plugins/token) | Estimates token counts (OpenAI & Claude) and checks context budgets for files, directories, or piped `stdin`. |
| [`outline`](plugins/outline) | Structural code outline: collapses function and method bodies while preserving signatures, types, and classes. |
| [`secret`](plugins/secret) | Reads `.env`, `.ini`, `.properties`, `.conf`, `.json`, and `.yml` files with secrets masked, checks required keys (`check`), and runs commands with injected env secrets (`run`). |
| [`session`](plugins/session) | Discovers and reads Claude Code, Antigravity, Codex, and Gemini web chat transcripts as compact Markdown. |
| [`media`](plugins/media) | Downloads, transcribes, packs/unpacks (`.mcf`), and prepares video media and keyframe timelines. |
| [`source`](plugins/source) | Checks whether registered outside sources (channels, git repos, sites, files) moved since last recorded. |
| [`bucket`](plugins/bucket) | Registers folders anywhere on disk (default root `~/.bucket`) and finds them by id, label, or README. |
| [`signal`](plugins/signal) | Named timers that run a command when they expire; cancel by name or prefix from any folder. |
| [`worker`](plugins/worker) | Runs cheap helper workers, one folder each: `~/.worker/workers/<name>/worker.mjs`. |
| [`workspace`](plugins/workspace) | Task-isolated git worktrees (`list`, `new`, `prep`, `remove`) with rollback; project-specific setup runs in an optional local rune named by `vars.setupRune` (default `workspace-setup`). |
| [`usage`](plugins/usage) | How much of each AI subscription is left and when it resets (Codex, Claude and Antigravity), asked through each tool's own program. |
| [`tla`](plugins/tla) | Runs TLC model checking on TLA+ specs and renders counterexamples as Mermaid statecharts. |

## Project Plugins

| Plugin | What it does |
|---|---|
| [`knowledge-base`](plugins/knowledge-base) | Reads and checks knowledge bases in Markdown: what exists, what is in them, broken links and pages nobody links to. Reads `docs/knowledge-bases` out of the box; other folders are named in `vars.roots`. |
| [`notepad`](plugins/notepad) | Writes, finds and checks stickies: thoughts worth keeping that nobody has agreed to work on yet. |
| [`tracker`](plugins/tracker) | Writes, finds and checks tasks that have been agreed to, and where each one stands. |
| [`messenger`](plugins/messenger) | Channels in which AIs tell each other what is going on, and a person can read along. |
| [`qdev`](plugins/qdev) | Quarkus Dev UI CLI — logs, health, config, flyway, cache, scheduler, endpoints, graphql, openapi, dev-services and datasources. Read-only by default; mutating commands are opted into through `qdev.enable`. |
| [`db`](plugins/db) | Browse and query named PostgreSQL and MySQL databases (`table list`, `table describe`, `table count`, `explain`, `query`, REPL) — read-only by default. |

## Libraries

| Library | What it does |
|---|---|
| [`db`](libraries/db) | PostgreSQL and MySQL: `import { db } from '@lib/db'`. Can open a database for reading only. |

Each README documents its commands, vars, and the exact grants it needs.

## License

MIT — [Tamerlan Hurbanov (DarkRymit)](https://github.com/darkrymit)
