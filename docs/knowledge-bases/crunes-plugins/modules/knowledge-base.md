---
type: module
title: knowledge-base
description: Reads OKF knowledge bundles — what exists, what is in them and their text — from roots that must be configured rather than discovered, because a grant matches the pattern a rune passes and not the paths it resolves.
tags: [plugin, knowledge-base, okf]
resource: plugins/knowledge-base/
---

# knowledge-base

Queries knowledge bundles: which exist, what is in one, and the text of a document. It also makes a knowledge base, a folder or a page. It is what reads this project's own bundles, including this one.

Ships with a single root, `docs/knowledge-bases`, and grants that follow the configured roots.

## Roots are configured, never discovered

The plugin does not scan for bundles. Every root is named in `vars.roots`:

```json
"vars": { "roots": ["docs/knowledge-bases", "engine/docs/knowledge-bases"] }
```

The plugin's own grants are written with `${vars:roots}`, which crunes fills in once for each root, so a root needs no permission beside it.

**This is forced by how permissions work, not chosen for simplicity.** A grant is matched against the pattern string the rune passes to `fs.glob` — not against the paths that pattern resolves to. A rune that discovered a directory at runtime and built a glob from it would be passing a pattern nobody could have granted in advance, so the discovery would always be refused.

Configuring roots turns that constraint into an explicit, auditable list. It also means **a bundle nobody registered is invisible rather than broken**: the files are there and the rune does not know about them. Registration and authorship are two separate acts, and forgetting the second is the most common way a new bundle appears to do nothing.

A project that writes a plain `allow` for this rune [replaces those grants](/gotchas/allow-replaces.md), and then has to list all three for every root itself.

## Templates

A document with `knowledge_base_template: mustache` is filled in from `values.json` at the root of its bundle. Where the values of a page in a package come from crunes, those of a project come from this one file, and the plugin knows nothing else. A value that is missing is reported above the text, which is then shown as written.

`src/mustache.js` is a copy of the npm package, so that installing the plugin needs no npm. `src/template.js` makes a missing name an error, as crunes does in its own `docs` module. They are two small copies on purpose: the plugin runs in the sandbox and on versions of crunes it does not choose.

## Its own knowledge

`docs/` ships with the plugin and is read with `crunes docs`: what a knowledge base is for, recipes, and the layout, which each project copies. The copy of this one, with its additions, is [in the umbrella](knowledge-base:crunes/specs/knowledge-base.md). Because it is copied, the layout links to no other page; a test checks that.

## Writing

`init` makes a knowledge base. It takes the templates and the rules from `docs/specs/layout.md` when it runs, so the code has no second copy of them; it reads that page as `@plugin/`, so it works only in the installed plugin. `page new` makes a page and `folder new` one folder, each with its line in the index above. A folder needs a sentence of its own, so `page new` does not make one on the way: it stops, and the commands are chained. There is none that changes a page.

## Checks

`knowledge-base page broken` finds links pointing at documents that do not exist. `knowledge-base page dead` finds documents nothing points at, a missing title or description, and index lines that differ from what the document says about itself. Findings are sections of the type `problems`, because crunes ends with exit code 1 for those.

Extraction ignores fenced code blocks and inline backticks, so a path written as an example inside a snippet is not mistaken for a link. Without that, every document showing a sample path reported a broken reference to a file that was never meant to exist.

**Extensionless references resolve.** A link may name `specs/knowledge-base` or `specs/knowledge-base.md`, which matters because a path pasted from a search tool rarely carries the extension.

## Boundary

It reads markdown and reports on it. Of the [layout standard](knowledge-base:crunes/specs/knowledge-base.md) it checks only what a reader stumbles over: links, titles, descriptions and the lines of the indexes. It will read a bundle whose categories are invented, and report nothing about that.
