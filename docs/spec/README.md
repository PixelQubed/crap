# CRAP specification

Version 0.1 (draft). The key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119.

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

The front matter is defined by [`schemas/record.schema.json`](../../schemas/record.schema.json). Rules that span records are defined in [Records](records.md#rules-across-records). `crap check` implements both.

## Conformance

A project conforms to CRAP 0.1 when:

1. its records are in a `crap/` folder laid out as in [Records](records.md#layout);
2. every record's front matter validates against the schema;
3. every rule across records holds; and
4. no record states human approval that the human did not give.

Rule 4 cannot be fully checked by a tool. The tool checks that approval is always attributed to a specific authority record. People and reviewers check that the record is true.
