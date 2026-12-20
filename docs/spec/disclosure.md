# Progressive disclosure

Different readers need different depths. CRAP defines four disclosure levels. Each is useful on its own, and each deeper level links to, rather than repeats, the records it draws on.

| Level | Reader | Content | Template |
|---|---|---|---|
| 1. Public disclosure | Ordinary users | A short README-compatible statement: how AI is used, who is responsible, where the methodology is described | [level 1](../../templates/disclosure/level-1-public.md) |
| 2. Development methodology | Contributors, interested users | Human and agent responsibilities, workflow, research and implementation practice, verification, agent specialisation, information handling, quality assurance | [level 2](../../templates/disclosure/level-2-methodology.md) |
| 3. Decision history | Developers, technical reviewers | A curated index of decision records, each with problem, contributions, alternatives, disagreements, evidence, decision, consequences and revisions | [level 3](../../templates/disclosure/level-3-decisions.md) |
| 4. Supporting evidence | Maintainers, researchers, auditors | References to benchmarks, experiments, test results, reproduction instructions, implementation history, commits, research records and verification reports | [level 4](../../templates/disclosure/level-4-evidence.md) |

## Depth is not access

A deeper level explains more. It never grants access. Each level is generated or curated for a given audience, and records are filtered by classification before they are included. An auditor reading level 4 of a public export sees the public evidence and the ids of restricted evidence, not its content.

## What disclosure never requires

Disclosure MUST NOT require publishing complete conversations, private prompts, confidential data or internal model reasoning. CRAP discloses curated explanations of decisions and observable evidence. A decision record explains why; it does not transcribe how the conversation went.

## Generation

Levels 1 and 2 are mostly written by hand and change rarely. Levels 3 and 4 are indexes over records and can be generated, then curated. Generation filters by classification and recipients deterministically ([governance](governance.md)).
