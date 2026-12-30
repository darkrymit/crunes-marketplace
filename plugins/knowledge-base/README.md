# Crunes Plugin: knowledge-base

Query knowledge bundles: `init`, `folder new` and `page new` make a knowledge base, a folder and a page, `list` shows what bundles exist and how they are laid out, `page read` returns document text, `page search` finds documents by their words, `page broken` finds links that lead nowhere, and `page dead` finds documents nobody links to and indexes that no longer fit. Bundles are discovered from document frontmatter rather than from configuration, so adding a bundle to a project is a matter of writing an `index.md`, not editing config. A bundle is a knowledge base; the word is that of the format underneath, OKF.

## Install

```bash
crunes -p marketplace add darkrymit/crunes-marketplace
crunes -p plugin install crunes@knowledge-base
crunes -p run knowledge-base list
```

It brings its own pages: `crunes docs list knowledge-base` shows what a knowledge base is for, recipes, and the whole layout with templates.

Out of the box the plugin looks in `docs/knowledge-bases`. Any other layout needs configuration — see [Configuring roots](#configuring-roots).

## Bundle contract

A bundle root is an `index.md` whose frontmatter names it with **`knowledge_base`**. That name is the bundle id every ref is built from.

```markdown
---
okf_version: "0.2"
knowledge_base: core
knowledge_base_version: "0.1"
---
# Core knowledge

The prose before the first ## heading becomes the bundle's summary.
```

The plugin extends OKF v0.2 (`github.com/GoogleCloudPlatform/open-knowledge-format`). `knowledge_base`, `knowledge_base_version` (the version of the layout) and `knowledge_base_template` are its own fields; `okf_version`, `type`, `title`, `description`, `tags`, `resource`, `status` and `verified` are OKF's. The OKF fields are read where present and used to enrich output — `resource` names the source file a document is about, `status` and the trust tier derived from `verified` say how far to rely on it — but **none of them is required to list or read a document**; `dead` asks for a title and a description, as the layout does. A document whose frontmatter is missing or does not parse stays listable and readable; it is simply reported as `(untyped)`.

Only `knowledge_base` gates discovery. A bundle marked with `okf_version` alone will not be found.

## Commands

### `knowledge-base list [--brief]`

One section per bundle: its id, its directory, its title and summary, and a tree of every directory carrying an `index.md`. The indented entries in that tree are exactly the refs `folder read` accepts, and the trailing number is how many documents sit directly in that directory.

`--brief` drops the titles and summaries, keeping ids, paths, counts, and the tree.

Section names are bundle ids, so a single knowledge base is selected with a section filter rather than a flag:

```bash
crunes -p run -s core knowledge-base list
```

The filter is a flag of `crunes run`, so it stands before `knowledge-base`. An id that no bundle has is an error.

### `knowledge-base page read <refs...>` and `folder read <refs...>`

`page read` prints each named document in full, `folder read` the index of each folder. Then comes every document those documents link to, one hop deep, in brief. A brief is the title, description, and `##` headings — enough to decide whether a full read is worth it. To get a linked document in full, pass it as a ref of its own.

Accepted ref forms (with or without `.md` extension):

| Form | Meaning |
|---|---|
| `core/specs/alpha` (or `.md`) | Bundle id and path — what `list` prints, and the canonical form |
| `knowledge-base:core/specs/alpha` (or `.md`) | The same, in the form documents use to link to each other |
| `core` | A bundle root, or any directory carrying an `index.md` |
| `/specs/alpha` (or `.md`) | Bundle-absolute; resolves inside the linking document's own bundle |
| `docs/knowledge-bases/specs/alpha` (or `.md`) | A plain filesystem path, as pasted from a search tool |

If both a document file and a directory index match (such as `modules/lead.md` and `modules/lead/index.md`), `page read` takes the document and `folder read` the index.

A bundle-absolute ref that matches more than one bundle is reported with the full refs to choose from, ready to paste back:

```
/specs/shared.md — in 2 bundles. Use one of: core/specs/shared.md  extra/specs/shared.md
```

A document with `knowledge_base_template: mustache` in its frontmatter is filled in from `values.json` at the root of its bundle. When a value is missing it is shown as written, with the reason above it. See `crunes docs read knowledge-base/recipes/values`.

### `knowledge-base page search <name> <words...>`

Lists the documents that hold all the words, in their text, title, description or tags. `page search --all <words...>` looks into every bundle.

```bash
crunes -p run knowledge-base page search core late parcels
```

### `knowledge-base init <name> "<title>"`

Makes a knowledge base in the folder that `roots` names; with several, `--at` says which. It writes the `index.md`, a `README.md` for people, an `AGENTS.md` for AIs, and `specs/knowledge-base.md`, the project's own copy of the layout. The folder around it gets the same three files when they are missing. `--description` is required.

```bash
crunes -p run knowledge-base init core "Core knowledge" --description "How the core works."
```

### `knowledge-base page new <folder> "<title>"`

Writes one page and its line in the index of the folder. `--description` and a text on standard input are required, `--tags a,b` is not.

```bash
crunes -p run knowledge-base page new core/specs "Orders" --description "How an order is stored." <<'END'
An order is open, paid or cancelled.
END
```

The title becomes the name of the file, and the first heading. The type is the singular of the nearest folder above that is one of the common categories, such as `spec` in `specs/`, else `page`. When something is missing, or the folder is not there, it says so and writes nothing.

### `knowledge-base folder new <folder> "<title>"`

Makes one folder: its `index.md` with the title and the `--description`, and its line in the index above. The folder above has to be there. For a page two folders deep, chain them:

```bash
crunes -p run knowledge-base folder new core/auth "Sign-in" --description "How people sign in." &&
crunes -p run knowledge-base folder new core/auth/decisions "Decisions" --description "Why it works this way." &&
crunes -p run knowledge-base page new core/auth/decisions "Sessions" --description "Why sessions end after a day." <<'END'
Somebody left a shared computer signed in.
END
```

There is no command that changes a page. Edit the file, and `dead` says when a line no longer fits.

### `knowledge-base page broken <refs...>`

Finds links that lead nowhere, in documents and indexes. A ref is a document, a folder with everything below it, or a bundle; `--all` looks at every bundle. A link into a bundle that this project does not have is a warning, because nobody can decide it here.

### `knowledge-base page dead <refs...>`

Finds what a reader would miss, or be told wrongly. It takes the same refs and `--all`:

- a document or folder that no index and no document links to
- a document without a title or a description, or with front matter that is no proper YAML; `README.md` and `AGENTS.md` at the root of a bundle need none
- a line in an index that says something else than the description of its document, or than the first paragraph of the index of its folder, with the line to paste

`broken` and `dead` end with exit code 1 when they find something, or when a root could not be searched. Warnings alone do not. Started through Volta on Windows, every error of crunes arrives as 126, so check for "not 0".

## Configuring roots

The plugin looks in `docs/knowledge-bases`. Any other layout is configured through the fully-qualified override key, where `roots` replaces that default:

```json
{
  "runes": {
    "crunes@knowledge-base:knowledge-base": {
      "vars": { "roots": ["docs/knowledge-bases", "engine/docs/knowledge-bases"] }
    }
  }
}
```

Write `roots+` instead to keep `docs/knowledge-bases` and add to it.

**No permissions are needed.** The plugin's own grants are `fs.glob:${vars:roots}/**/*.md`, `fs.read:${vars:roots}/**` and `fs.write:${vars:roots}/**`, which crunes fills in once for each root. They need crunes 0.15 or later.

**A root of `"."` is the exception.** The plugin searches it as `**/*.md`, so it also needs `"allow+": ["fs.glob:**/*.md"]` in the entry's `run.permissions`.

**A project that declares its own `allow` still replaces the plugin's grants**, and then has to list all three for every root. Remove that list, or write it as `allow+`.

A root whose grants are missing does not fail the command. It is reported in `list` output as a named problem, so an incomplete allow list looks like this rather than like silence:

```
! could not search:
  engine/docs/knowledge-bases/**/*.md — 'fs.glob:engine/docs/knowledge-bases/**/*.md' is not permitted.
```
