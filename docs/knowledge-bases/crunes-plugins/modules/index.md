# Modules

One page per plugin: what it does and the boundary it keeps.

## Documents

* [bucket](/modules/bucket.md) - Global isolate registry for folders anywhere on disk (default root `~/.bucket`), searchable by id, label, or README.
* [db](/modules/db.md) - PostgreSQL and MySQL for sandboxed runes as @lib/db, whose native half opens the connections with pinned drivers, names a permission without user or password, and can hold a connection to reading.
* [db (plugin)](/modules/db-plugin.md) - First-party PostgreSQL and MySQL inspector, query runner, and REPL built on @lib/db — read-only by default with per-database access tiers and optional SQLite schema cache.
* [knowledge-base](/modules/knowledge-base.md) - Reads OKF knowledge bundles — what exists, what is in them and their text — from roots that must be configured rather than discovered, because a grant matches the pattern a rune passes and not the paths it resolves.
* [media](/modules/media.md) - Global isolate pipeline for downloading video media, extracting keyframes, transcribing speech, and packing `.mcf` archives.
* [messenger](/modules/messenger.md) - Writes, finds and checks channels in which AIs talk about their work.
* [notepad](/modules/notepad.md) - Writes, finds and checks folders of stickies, thoughts nobody has agreed to work on yet.
* [outline](/modules/outline.md) - Global structural code outliner that collapses function/method bodies for brace languages and Python, with piped `stdin` support.
* [qdev](/modules/qdev.md) - Quarkus Dev UI access over HTTP and a JSON-RPC websocket, observation-only until a project opts into named commands, with five controls governing what resolved configuration may reveal.
* [secret](/modules/secret.md) - Global masked config reader and env runner for .env, .ini, .properties, .conf, and .json files that scrubs secret values and inline URL credentials.
* [session](/modules/session.md) - Global isolate reader for Claude Code, Antigravity, Codex, and Gemini web chat transcripts with list, digest, and inspect lenses.
* [signal](/modules/signal.md) - Global named timers stored under ~/.signal/armed/ that run a command when they expire, cancellable by name or prefix from any folder.
* [source](/modules/source.md) - Global isolate tracker for checking whether registered channels, git repos, sites, or files moved since recorded.
* [tla](/modules/tla.md) - Global TLA+ / TLC model checker runner that downloads or locates tla2tools.jar and renders counterexample traces as Mermaid statecharts.
* [token](/modules/token.md) - Global token counter (OpenAI & Claude) for files, directories, and piped `stdin`, with budget warnings via `--warn`.
* [tracker](/modules/tracker.md) - Writes, finds and checks folders of tasks, work that has been agreed to.
* [usage](/modules/usage.md) - Global AI subscription usage checker querying Claude Code, Codex, and Antigravity CLI usage endpoints to show remaining quota and reset times.
* [worker](/modules/worker.md) - Global registry and runner for named local-model CLI worker profiles stored in ~/.worker/workers/<name>/worker.mjs.
* [workspace](/modules/workspace.md) - Global git worktree manager under toolkit/workspaces/ with an optional project setupRune hook (default workspace-setup).
