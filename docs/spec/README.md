# CRAP specification

Version 0.2 (draft). The key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119.

| Document | Defines |
|---|---|
| [Records](records.md) | The common record format, identifiers, references and lifecycle rules |
| [CRAP decisions](crap.md) | Architectural decision records with contributions and lineage |
| [PISS proposals](piss.md) | Speculative hypotheses, proposals and research questions |
| [SNITCH challenges](snitch.md) | Disagreements, corrections and evidence that changed direction |
| [SIGH authority](sigh.md) | Human objectives, constraints, delegations, overrides and acceptances |
| [Evidence](evidence.md) | Evidence records, origins and verification states |
| [Governance](governance.md) | Classification, recipients, inheritance, redaction and publication |
| [Disclosure](disclosure.md) | The four disclosure levels |

The front-matter grammar is defined in [Records](records.md#front-matter), and the fields of each record type by [`schemas/record.schema.json`](../../schemas/record.schema.json). Rules that span records are defined in [Records](records.md#rules-across-records). `crap check` implements all three.

## Conformance

A project conforms to CRAP 0.2 when:

1. its records are in a `crap/` folder laid out as in [Records](records.md#layout), whose `config.json`, if present, is valid ([Records](records.md#configuration));
2. every record's front matter is in the [grammar](records.md#front-matter), or, in a store of format 0, in the form earlier versions read, and validates against the schema;
3. every rule across records holds; and
4. no record states human approval that the human did not give.

Rule 4 cannot be fully checked by a tool. The tool checks that approval is always attributed to a specific authority record. People and reviewers check that the record is true.

## Changes in 0.2

- **Random identifiers.** New identifiers use an `R` and 24 random hexadecimal digits, so that independent branches can create records without colliding. Numeric identifiers remain valid, and readers MUST accept both ([Records](records.md#identifiers)).
- **Store format.** `config.json` states the store's format as `format`, a whole number. A store without it is format 0. Format 1 is the store of version 0.2. A reader of format 1 also reads format 0, which may hold identifiers of either form, because random identifiers came before the marker. A reader MUST refuse a store whose format is higher than it supports, and SHOULD say to upgrade, so that an older tool cannot silently misread a newer store. Each later change that an older reader would misread raises the format ([Records](records.md#configuration)).
- **Public stores.** `config.json` may declare the store public with `"public": true`. A public store holds only publishable records, without redaction blocks ([Governance](governance.md#public-stores)).
- **File names.** A record's file may be named by its identifier alone. A writer MUST do so when the record's classification is not publishable ([Records](records.md#identifiers)).
- **Approval binding.** A SIGH record names the decisions it decides in `decides`. An `acceptance` or `rejection`, and a `review` that accepts or rejects a decision, binds the text it decided with a digest of the decision's normalised Decision section; a change to that section needs a new decision by a human. The authority of an accepted or rejected decision MUST name it back ([SIGH](sigh.md#binding-approval-to-a-decision)).
- **Authority over time.** A superseded or revoked SIGH record takes effect from the date of the record that superseded or revoked it, named in `superseded_by` or `revoked_by`. Decisions it covered before that date stay valid. `revocation: void` withdraws authority that was never valid. A decision is decided again in a new SIGH record, and its `authority` is never overwritten ([SIGH](sigh.md#rules)).

- **Front-matter grammar.** CRAP defines its own front-matter grammar, in place of a subset of YAML ([Records](records.md#front-matter)). A value is plain, or in double quotes with `\"` and `\\` as the only escapes; a list is `[a, b]` or a run of `  - item` lines. Single quotes, `#` comments and blank lines are not part of it. A line in the looser form that earlier versions read is read as they read it, and reported: a warning in a store of format 0, an error from format 1. Delimiters are lines of exactly `---`.
- **Fields by type.** Each record type has only the common fields and its own, which the schema lists, and any other field is an error. A reader refuses a field it does not know, naming it, so that a field added later makes an older reader fail rather than misread ([Records](records.md#common-fields)).
- **Calendar dates and sections.** A `date` must exist in the calendar. A heading inside a code fence is not a section ([Records](records.md#body-sections)).
- **History.** A tool MAY compare a store with an earlier revision of itself. A status moves only forward, a human's SIGH record is not edited after the fact, and an ID is never reused ([Records](records.md#status-transitions), [Governance](governance.md#history)).

The binding rules are part of format 1, and are warnings in a store of format 0; the time rules apply in every format. The format number is unchanged. A change raises it when an older reader would misread the store, and these do not: a reader of format 1 that predates them reports `decides`, `revoked_by` and `revocation` as unknown fields, because the schema allows no field it does not list, and so refuses the store loudly rather than reading it wrongly.

The grammar is in format 1 for now, and whether it should raise the format is open. Each line in it is read as the specification of format 1 read it, as YAML, and as earlier versions of the tool read it, with one exception: those versions keep the backslashes in a double-quoted value with `\"` or `\\`. No record they wrote holds one, but this tool writes one for any value with a quote or a backslash, which an earlier version then shows with the backslashes. By the rule above, an older reader that misreads the store raises the format. The maintainer decides between raising it to 2 and keeping 1 with this exception ([CRAP-R0aac49f9af187cd2e1f0074a](../../crap/decisions/CRAP-R0aac49f9af187cd2e1f0074a-define-crap-s-own-front-matter-grammar.md)). A line outside the grammar is reported, not misread. Field scoping applies in every format, like the time rules.

The rules across records were also stated more exactly. The [changelog](../../CHANGELOG.md) lists each change.
