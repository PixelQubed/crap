# Contributing

CRAP is pre-release. For anything larger than a small fix, please open an issue to discuss the change first.

## How changes are made

CRAP is developed with CRAP.

- A significant change to the specification, schema or tooling needs a decision record in [`crap/decisions/`](crap/decisions/). Create one with `node bin/crap.mjs new crap "<title>"`. It stays `proposed` until a maintainer accepts it with a SIGH record.
- Ideas that are not ready go in [`crap/piss/`](crap/piss/). Disagreements with an existing record go in [`crap/snitch/`](crap/snitch/).
- Routine fixes need no record.

## Checks

Node.js 22 or later. No dependencies.

```sh
npm test         # unit tests, including CRAP's own records and every link in the repository
npm run check    # crap check --links --all on this repository, example project included
```

Both must pass before a change is merged.

## Writing

- UK English. Technical documents are plain and precise. Keep the jokes in the names, the README and the acknowledgements.
- Never record an approval, conversation, disagreement or result that did not happen. Write "Unknown." where a fact is not known.
- Do not commit private material: prompts, transcripts, credentials, personal information or machine-specific paths.

## Licensing of contributions

Contributions are accepted under the licence of the part they change: MIT for code, CC BY 4.0 for documentation and records, and CC0 for templates, schemas and examples. See the [README](README.md#licence).

## AI-assisted contributions

AI-assisted contributions are welcome. Describe the contributions in the decision records rather than in commit messages, and say what you checked yourself. You are responsible for what you submit.
