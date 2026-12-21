# Architecture

CRAP has four layers. Each depends only on the layers above it in this list.

| Layer | What it is | Where |
|---|---|---|
| Specification | The record model, lifecycles, rules, governance and disclosure | [docs/spec/](spec/README.md), [schemas/](../schemas/record.schema.json) |
| Record store | Plain Markdown files in the project's own repository | a project's `crap/` folder |
| Tooling | A dependency-free library and command-line tool that read, create, validate and (later) export records | `lib/`, `bin/crap.mjs` |
| Integrations | Harness-specific glue: a short instruction, an on-demand skill, hooks that propose evidence records | [docs/integration/](integration/README.md), and outside this repository for machine-specific configuration |

## Design choices

- **Files, not a service.** Records are text in the repository they describe, versioned with the code, reviewable in pull requests, and readable without CRAP installed. There is no database, daemon or cloud dependency. Indexes are regenerated from the files when needed.
- **CRAP's own front-matter grammar.** Machine-readable fields sit in a small block with a [grammar of its own](spec/records.md#front-matter), which needs no library to parse and which YAML readers can still display. Everything else is prose for people.
- **One schema, interpreted.** `schemas/record.schema.json` is the single definition of front matter. The tooling interprets it with a small JSON Schema subset and refuses keywords it does not implement, so the schema and the checker cannot drift silently. Other implementations can use any JSON Schema 2020-12 validator that asserts `format`, for the calendar check of dates.
- **Deterministic checks.** References, lifecycles, authority, inheritance and links are checked by code. No rule depends on a model's judgement. Agents are users of the tooling, not part of it.
- **Progressive reading.** Tools give one line per record (`list`) or one record with its inbound references (`inspect`), so people and agents read only what they need.
- **Specification first, tooling second.** The CLI implements the specification. It does not define it, and other tools may implement it differently.

## Data flow

```
owner words ─▶ SIGH ─┐
ideas, research ─▶ PISS ─┼─▶ CRAP decision ─▶ disclosure (levels 1–4, filtered by classification)
challenges ─▶ SNITCH ─┘          ▲
tests, benchmarks, reviews ─▶ EV ─┘
```

Records reference each other by id. A record derived from another inherits its classification. Exports filter by classification and recipients before anything leaves the project.

## Scale and cost

A project with thousands of records is a few megabytes of text. A linear scan validates it in well under a second, so no index or cache is needed yet. The maintenance cost that matters is human and agent attention. That is controlled by [proportionality](methodology.md#proportionality): only significant decisions get records.

## Versioning

The specification and schema are versioned together (0.2 now). Each store also states its format in `crap/config.json`, so that a tool refuses a store newer than it reads instead of misreading it ([store format](cli.md#store-format)). Breaking changes to the front matter will come with a migration in the tooling, and records will not be rewritten silently.

## Planned components

Export and disclosure generation, information filtering and redaction, evidence collection from check results, and harness integrations. See the [roadmap](../ROADMAP.md).
