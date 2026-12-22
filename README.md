# CRAP

**CRAP Records Architectural Provenance**

*Git blame tells you who. CRAP tells you why.*

[![This project gives a CRAP](https://img.shields.io/badge/this%20project-gives%20a%20CRAP-7b5a3c)](https://github.com/PixelQubed/crap) [![Financially support this CRAP](https://img.shields.io/badge/financially%20support-this%20CRAP-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/pixelqubed)

CRAP is a human-led methodology, specification and toolset for recording how software comes to be the way it is: what was decided, why, who proposed it, what the humans and the agents each contributed, what was challenged, what evidence changed minds, and who accepted responsibility. It works the same whether you write every line yourself or delegate most of the implementation to AI agents.

Get your CRAP together.

## The family

| Component | Recursive acronym | Records |
|---|---|---|
| **CRAP** | CRAP Records Architectural Provenance | Decisions, with contributions, alternatives, evidence, consequences and revisions |
| **PISS** | PISS Is Still Speculative | Hypotheses, proposals, research questions and unverified expectations |
| **SNITCH** | SNITCH Notes Instances That Challenged Hypotheses | Disagreements, corrections, failed hypotheses and evidence that changed direction |
| **SIGH** | SIGH Is Guided by Humans | Human objectives, constraints, delegated scopes, overrides, reviews and acceptances |

Evidence records (`EV`) sit underneath all four, separating where a claim came from (its *origin*) from how well it has been checked (its *verification*).

## What a reviewer can establish

What was built and why. Who proposed the approach. What the human contributed: architecture, direction, research, experiments, criticism, creative decisions, verification or code. What the agents contributed. Which alternatives were considered. Where humans challenged agents, and where agents challenged humans. Which assumptions proved wrong, and which evidence changed a decision. How correctness was established. Who accepted responsibility.

CRAP does not measure contribution as a percentage of generated lines. It records contributions as what they were.

## Quick start

CRAP needs Node.js 22 or later and has no dependencies, so there is nothing to install. Get the tool once, then use it in your own project.

```sh
git clone https://github.com/PixelQubed/crap.git
cd crap
npm test        # optional: the tool's own tests
npm link        # puts a "crap" command on your path; "npm unlink -g crap" removes it
```

Without `npm link`, run `node <path-to-your-clone>/bin/crap.mjs` wherever this page says `crap`. Then, in your own project:

```sh
cd path/to/your/project
crap init                                       # creates crap/ with config.json and the record folders
crap new crap --by human "Use SQLite for the local cache"
crap check                                      # validate records, references and authority
```

New records are classified `project`, which is not publishable, so they are named `<id>.md`, without the title, until you pass `--classification public`. If your repository is public, set `"public": true` in `crap/config.json`: `crap check` then refuses records that may not be published, and `crap new` defaults to `public`. See [public stores](docs/spec/governance.md#public-stores).

`crap new` makes a draft: a decision starts `proposed`, and nothing makes it accepted by itself. Acceptance needs a SIGH record that quotes the human's own words, which the decision names in `authority:` when its status becomes `accepted`. Create one with `crap new sigh "Owner accepts the cache design"`, change its `kind: objective` to `kind: acceptance` (or `rejection`), write what was actually said, and add the `decides:` line that `crap accept <id>` prints, which binds the acceptance to the decision's current text. `crap check` will tell you if the two do not agree, or if the decision's text changes later. Never record an approval that did not happen.

From any subfolder, `crap` finds your project's store by looking upwards, as far as the repository root (or the file-system root, outside a repository). Only `crap init` creates one. More: `crap list piss` shows open questions at a glance, and `crap inspect <id>` shows one record and what refers to it. See the [command reference](docs/cli.md).

Records live in a project's `crap/` folder as Markdown with a small front-matter block. They are meant to be read by people first, then by tools and agents. See the [specification](docs/spec/README.md), the [methodology](docs/methodology.md) and the [example project](examples/hypothetical-project/crap/README.md).

**Working on parallel branches?** Each `crap new` allocates its own random ID offline. Existing numeric IDs remain valid. Upgrade every writer and checker before using the new format. [Parallel work and recovery](docs/cli.md#parallel-work-and-recovery)

**Reviewing a pull request?** `crap check --links --all --since origin/main` compares the records with the base branch: a record removed, a status moved back, an accepted decision's text changed after the fact, a reused ID and a widened `publishable` are reported, and the decisions the change accepts are listed with their digests. A removed record is only a warning, which does not fail the check, so read the warnings. [Checking history](docs/cli.md#checking-history)

## Status

Pre-release (0.1.0). The specification, templates, schema and record checker exist. Disclosure generation, information filtering and harness integrations are planned; see the [roadmap](ROADMAP.md).

## How this project is made

CRAP is directed by its human maintainer, who sets its objectives, decides its architecture and is responsible for every release. The maintainer developed the founding brief with ChatGPT (Lumen) and gave it to Claude, which implemented the specification, tooling and documentation under the maintainer's direction and review. Attribution is kept in the records, not in commit messages. CRAP is developed with CRAP: its own decisions, proposals, challenges and authority records are in [`crap/`](crap/README.md), and its first case study is itself.

## ☕ Support Development

CRAP is free, open source and maintained independently.

If you find this project useful, consider buying me a brew.
Your support helps fund development, testing and the continued
production of high-quality CRAP.

**Coffee goes in. CRAP comes out.**

[Buy me a brew on Ko-fi](https://ko-fi.com/pixelqubed)

## Licence

| Part | Licence |
|---|---|
| Code: `bin/`, `lib/`, `tests/` | [MIT](LICENSE) |
| Specification, documentation and records: `docs/`, `crap/`, root Markdown | [CC BY 4.0](LICENSE-DOCS.md) |
| Templates, schemas and examples: `templates/`, `schemas/`, `examples/` | [CC0 1.0](LICENSE-TEMPLATES.md) |

The split is recorded in [CRAP-0011](crap/decisions/CRAP-0011-licence.md).

## Acknowledgements

The recursive naming convention used throughout this project was inspired by [Wine](https://www.winehq.org/) (Wine Is Not an Emulator).

My sincere thanks to the Wine developers and contributors for their extraordinary work in software compatibility, preservation and interoperability, and for demonstrating that serious engineering and a good sense of humour can coexist.

Without Wine, I may never have been inspired to PISS and CRAP all over my own work.

CRAP is not affiliated with or endorsed by the Wine project. More in [ACKNOWLEDGEMENTS.md](ACKNOWLEDGEMENTS.md); related work is in [prior art](docs/prior-art.md).

## Repository

| Path | Contents |
|---|---|
| [docs/methodology.md](docs/methodology.md) | The methodology: principles, roles, workflow and proportionality |
| [docs/spec/](docs/spec/README.md) | The specification: records, the four components, evidence, governance and disclosure |
| [docs/architecture.md](docs/architecture.md) | How the specification, tooling and integrations fit together |
| [docs/cli.md](docs/cli.md) | The command-line design, including the optional verb-first shell integration |
| [docs/integration/](docs/integration/README.md) | Integrating CRAP with agent harnesses, with Pi as the reference |
| [docs/prior-art.md](docs/prior-art.md) | Related work, and what CRAP does and does not add |
| [templates/](templates/) | Record and disclosure templates |
| [schemas/](schemas/record.schema.json) | The record front-matter schema |
| [crap/](crap/README.md) | CRAP's own records |
| [LICENSE](LICENSE), [LICENSE-DOCS.md](LICENSE-DOCS.md), [LICENSE-TEMPLATES.md](LICENSE-TEMPLATES.md), [LICENSES/](LICENSES/) | Licences, with the complete Creative Commons legal texts |
| [SECURITY.md](SECURITY.md) | How to report a vulnerability |
