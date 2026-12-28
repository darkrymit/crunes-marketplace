---
type: module
title: secret
description: Global masked config reader and env runner for .env, .ini, .properties, .conf, and .json files that scrubs secret values and inline URL credentials.
tags: [plugin, global, secrets]
resource: plugins/secret/
---

# secret

Reads configuration and `.env` files while masking sensitive keys and embedded `scheme://user:password@host` URL credentials so configuration shape can be inspected without leaking secrets into transcripts. It recognises names and shapes, so it errs towards hiding: whatever belongs to a sensitive name is masked, including continued lines and nested JSON or YAML, and an unknown token under an innocent name still gets through.

## Usage

Installed globally with `-g` (`crunes plugin install crunes@secret -g`), so it runs in any directory.

- `crunes -p run secret read <file>` — print the file with secret values and URL credentials masked
- `crunes -p run secret check <file> <keys...>` — verify required keys are present and non-empty without printing values
- `crunes -p run secret run <file> -- <command...>` — run a command with the file's keys loaded into its environment
- `-k, --key <name>` / `--keys <a,b,c>` — filter `read` output to named keys

## Permissions

Declares `fs.read` across files and `shell.run:*` (for `secret run`).
