# Agent instructions

CRAP is a methodology, specification and dependency-free Node.js tool for recording architectural provenance. These instructions are for any coding agent working in this repository.

- **Read progressively.** Start with `node bin/crap.mjs list`, then `node bin/crap.mjs inspect <id>` for the records you need. The specification is in `docs/spec/`.
- **Use the tool for structure.** Create records with `node bin/crap.mjs new <crap|piss|snitch|sigh|evidence> "<title>"`. Read the full ID from the created record. Never predict or renumber IDs.
- **Never invent authority.** A SIGH record quotes a human's actual words. Leave decisions `proposed` unless a SIGH record of a deciding kind covers them. Record unknown facts as "Unknown."
- **Attribute in records, not commits.** Name the agent and its role in the records it contributes to, and label your own reasoning as yours. Never present it as a human's. Keep AI attribution out of commit messages ([CRAP-0009](crap/decisions/CRAP-0009-attribution-in-records-not-commits.md)).
- **Keep speculation labelled.** Unverified ideas go in PISS. Do not mark an inference verified without citing evidence.
- **Before committing,** run `npm test` and `node bin/crap.mjs check --links --all`. Both must pass.
- **Public repository.** Do not add machine paths, private configuration, credentials, transcripts or personal information.
- **No dependencies** without a decision record that shows the need.
- **Style:** UK English. Specification documents are deadpan. The humour stays in names, the README and acknowledgements.
