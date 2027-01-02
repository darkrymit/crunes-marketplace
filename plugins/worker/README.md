# Worker

Thin, harness-agnostic REPL shell for coding-agent workers. A worker is a folder under a configured root containing a self-contained Node script `worker.mjs` and an optional `worker.json` metadata file. There is no registry: dropping a folder installs a worker, deleting it removes one.

## Usage

```sh
crunes -p run worker list [--json]
crunes -p run worker send   <name> <prompt|-> [--in <dir>] [--fresh] [--wait] [--timeout <s>] [--json]
crunes -p run worker peek   <name> [--json]
crunes -p run worker answer <name> <text|-> [--wait] [--timeout <s>] [--json]
crunes -p run worker stop   <name> [--force] [--json]
crunes -p run worker end    <name> [--json]
```

`send` auto-starts the worker's session if none is running (`--fresh` starts a new session). `answer` stays separate from `send` so a follow-up message never accidentally approves an open prompt.

## Settings (`vars.roots`)

Default roots are `[".workers", "~/.worker/workers"]` (earlier root wins on name collision). Override in `.crunes/config.json` (for example, `roots: [".workers"]` in an isolated test box so global workers are hidden):

```json
{
  "runes": {
    "crunes@worker:worker": {
      "vars": { "roots": [".workers"] }
    }
  }
}
```

## Worker protocol

`crunes@worker` invokes `node <root>/<name>/worker.mjs` with one JSON request on stdin:

```json
{ "action": "send", "name": "gus", "cwd": "/path/to/repo", "prompt": "check auth", "wait": true, "timeout": 300 }
```

`worker.mjs` prints one JSON object on stdout (plain text is also accepted):

```json
{ "status": "idle", "session": "s-1", "text": "Checked src/auth.js." }
```

Canonical statuses: `idle`, `working`, `asking` (with optional `asks: { text, options }`), `stopped`, `ended`, `error` (with `error`). Emitting structured `status` keeps state unambiguous even when Windows wrappers collapse non-zero exit codes.

Optional `worker.json` beside `worker.mjs` supplies metadata for `list` without executing the script:

```json
{ "harness": "antigravity", "config": "~/.gemini-gus/config", "description": "Gus implementation worker" }
```

## Permissions

- **`fs.glob` / `fs.read`:** `${vars:roots}/**`
- **`shell.run`:** only the plugin's own `src/runner.mjs`
