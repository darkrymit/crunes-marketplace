---
type: vision
title: Knowledge base
description: Why a project keeps a small, deep core of pages from which everything else is made, and what makes a page worthy of it.
tags: [purpose, why, pages, writing]
---

# Knowledge base

A rule helps in the case it was written for. A reason helps in the next one too. An AI that starts in the morning remembers nothing of yesterday, and it will meet almost only next cases. **So a knowledge base is written to pass on reasons.**

It is a project's core: what every file of the project is made from and checked against. Instructions for an AI are written out of it, examples and tests are drawn from it, a disagreement is taken to it. It is a source. If it only described what exists, one could read the code.

## Three kinds of knowing, side by side

`vision/` says what each part is meant to be and why. It is read to understand, and it argues. `practice/` holds the steps for a moment that has come. It is read to do it. `specs/` holds the exact contracts that a tool or many files must follow. It is looked up, and it states. A topic can have both: the vision is why the spec looks the way it does. `decisions/` records a settled fork that is hard to undo, with what was turned down, so that it is neither argued nor researched again. `glossary/` keeps the words.

Specs without a vision get followed until somebody changes the wrong line, because nobody could tell what it was for.

## Entered from anywhere

A reader comes with a question, through a search, a link or an index, and goes one layer deeper at a time: every folder has its own `index.md`, and it lists one level. **Nobody has to read anything first.** Each page makes sense alone, says in one line of its index what it is good for, and links to its neighbours for the curious. An index groups its pages under headings by the question a reader has.

Glossaries follow the same rule. The root one holds only the words and principles that cross topics, and each topic keeps short pages of its own words beside its vision. Words that people confuse stand next to each other: a slice beside a unit and a version, a shim beside a stopgap and a fallback. Sorted from A to Z they would be pages apart. A word that is used on one page only is explained there.

The full contract for folders, front matter, links and indexes is the [Knowledge base layout](/specs/layout.md).

## What makes a vision page

It has one idea and argues for it, under headings named for what they hold, without numbers. Most begin with **something that really happened**, because an idea that never met a real day is a decoration—and substrate-native visions (about model tiers, context physics, harnesses or isolation, where no human trade has a direct twin) ground themselves in observed runtime constraints and measurements instead. They say what follows, and how the project does it, beyond what is generally wise, and they give an example wherever a sentence could be read two ways.

Three short sections close it, so that readers can find them:

- **Where it stops**: when the idea is wrong, or costs more than it brings.
- **How you would notice**: what one could see in a single session if the idea were alive, and what shows only over time.
- **Where this comes from**: the known principles behind it, who they are from, and what each says in a line. Where the project differs from its source, that is said. An opinion is not presented as a measurement, and a name or year written from memory is looked up before the page is marked verified.

Each rule has one page that owns it. Other pages link there and repeat at most a sentence. What is undecided is marked *Open*. **A vision says what is wanted and why, with concrete steering anchors where they help.** It may name useful technologies, sites and kinds of mechanism, and map how runtime layers fit together so the page steers real work instead of staying pure theory, while stopping short of implementation over-specification: no pinned model IDs, CLI flags, tests, code lines or helper names, unless the path itself is the subject. Implementation specs wait until the shape is agreed, and unasked code details stay on the desk until then: a spec nobody asked for reads like a decision a month later. If a page wants another shape, it takes it; the shape serves the idea.

The front matter holds `type: vision`, `title`, a one-line `description`, `tags`, `generated` and `status`, and the body opens with an H1 equal to the title.

## One page, one question

A reader comes with a question. So a page is cut by **the question somebody really has**, "is this real, or chance?", and holds everything that answers it: a real case, how people who are best at it do it, what we do, where it stops. What several fields know under several names is told once, and the names stand beside it. The glossaries lead from a famous name or local term straight to its page.

A vision can say "hand over well" and be right, and nobody knows what to do in the morning. **A place where a page is wise and nobody could act on it is an empty place**, and a model fills it with whatever sounds good. Such a place gets the craft of people who do it for a living, and then our own steps, with what does not exist yet marked as such. Where no trade has an answer the page says so. What is different for us belongs to it, because our people forget overnight, never tire and agree too easily.

`practice/` is kept for the few things one opens **at the moment they happen**: a change of shift, a bad day, a lost key, an order. Somebody in that moment wants the steps and no argument.

A real case goes before an imagined one. A published one has its name and date, and one of our own is told anonymously. An imagined one starts so that everyone sees it: "picture a kitchen". A fact from memory is called that. Parts of a page are named after what is in them, in the order its story wants. A row of the same headings on every page is skimmed, and so is a table that is there because the last page had one.

Improving by adding is how a knowledge base silts up. When a new thought comes, the first question is which page's question it answers, and that page is written again from its question, with the old text as a quarry. What was in the old one is numbered beforehand and looked for afterwards.

## What stays out

Status and gaps live in a separate document, history lives in git, and decisions still being made live in the session that makes them. A rule's own reason lives beside the rule as a `why` comment, and a skill's reason in its `README.md`. The knowledge base holds the reason behind the whole mechanism.

## How a page changes

A new page is written with the owner, the person whose project it is: an outline, their corrections, a draft, their yes. They may hand over the outline as well and judge the finished draft. Afterwards it changes in place and always states what holds now. **A page may turn out to be mistaken; it may not stay that way.** When a piece of work makes a page untrue, the page changes inside it. When the team only notices that a page is wrong, it says so and offers the repair. The old thought stays in the history for whoever misses it.

An old idea has no right to stay because it was here first. What the owner decided is different: that changes only with their word.

## Where it stops

Not everything a team knows wants to be written. Some of it lives in how two people work together, and whoever followed a page about it would copy the words and miss the thing. And describing work can become a way of not doing it. Now and then the shelves are weeded.

## How you would notice

In one session: an AI reads two or three pages and makes a choice the owner would have made, in a case none of them mentions.

Over time: the owner opens a page to check one thing and is still reading ten minutes later.

## Where this comes from

**Programming as theory building** (Peter Naur, 1985): what matters is the understanding a team holds, and text is only its trace. So the text is written to rebuild an understanding.

**Diátaxis** (Daniele Procida): understanding and looking up are different needs, and want different pages.

**Evergreen notes** (Andy Matuschak): one idea, complete in itself, linked to others, and rewritten over the years.
