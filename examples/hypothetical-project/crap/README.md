# Example: a hypothetical project

**Everything in this folder is fictional.** "Quillstone" is an invented offline-first note-taking application. Its people, conversations, decisions and numbers were made up to show how CRAP records fit together. None of it describes real work. CRAP's real records are in [`crap/`](../../../crap/README.md).

Its records are synthetic examples. The store stands for a private project's, so its [`config.json`](config.json) does not declare it public ([public stores](../../../docs/spec/governance.md#public-stores)).

The story it tells:

1. The maintainer sets an objective: notes open instantly on low-end laptops ([SIGH-0001](sigh/SIGH-0001-notes-open-instantly.md)).
2. An agent proposes an in-memory index of every note ([PISS-0001](piss/PISS-0001-keep-a-full-in-memory-index.md)).
3. The maintainer challenges it on memory use. A benchmark shows the maintainer was right ([SNITCH-0001](snitch/SNITCH-0001-full-index-exceeds-memory-budget.md), [EV-0001](evidence/EV-0001-index-memory-benchmark.md)).
4. The proposal is rejected and a lazy index is decided instead ([CRAP-0001](decisions/CRAP-0001-use-a-lazy-title-index.md)), accepted by the maintainer ([SIGH-0002](sigh/SIGH-0002-maintainer-accepts-lazy-index.md)).

Check it with:

```sh
node bin/crap.mjs check examples/hypothetical-project
```
