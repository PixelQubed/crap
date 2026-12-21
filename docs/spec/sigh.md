# SIGH authority

**SIGH Is Guided by Humans.** An authority record holds a human's objective, constraint, delegated scope, override, review outcome, acceptance or rejection. It is how CRAP shows who was responsible for a decision, and how it lets agents work autonomously within boundaries that a human actually set.

## Fields

| Field | Required | Meaning |
|---|---|---|
| `type` | yes | `authority` |
| `kind` | yes | `objective`, `constraint`, `decision` (the human decided directly), `delegation`, `override`, `review`, `acceptance` or `rejection` |
| `by` | yes | The human or role who gave it, for example `owner` or `maintainers` |
| `decides` | see [binding](#binding-approval-to-a-decision) | The decisions this record decides. An `acceptance` or `rejection` lists each as `<id>@sha256:<hex>`, the digest of the Decision section it decided. A `decision` or `override` lists each by its ID alone. A `review` lists either form. A `delegation` MAY list decisions, by ID alone; its list binds no text and is not required. Other kinds have no `decides`. |
| `revoked_by` | no | On a `revoked` record: the SIGH record in which a human withdrew it. The revocation takes effect from that record's `date`. |
| `revocation` | no | On a `revoked` record: `void`, when the authority was never valid, such as fabricated or mistaken authority |

## Sections

| Section | Content |
|---|---|
| Statement | The human's words, quoted exactly, with when and where they were given |
| Scope | What it authorises, constrains or decides, and what it does not |

## Rules

1. A SIGH record MUST quote or faithfully reference something a human actually said or did. Agents MAY write the record; they MUST NOT invent its content.
2. Approval is specific. A general objective or constraint does not accept every decision made in pursuit of it. Only a `decision`, `acceptance`, `rejection`, `review`, `override`, or a `delegation` whose scope covers the decision, can serve as a decision's authority. An `acceptance` cannot reject a decision, and a `rejection` cannot accept one. A SIGH record that is a decision's authority names that decision in `decides`, unless it is a delegation ([binding](#binding-approval-to-a-decision)).
3. A `delegation` defines a boundary within which agents act without asking, and MUST state that boundary. Routine actions inside it need no further confirmation. SIGH exists to remove unnecessary confirmation loops, not to add them. A delegation need not list the decisions made under it. It MAY list some by ID alone, but that list binds no text, so a decision made under a delegation is not bound to its wording.
4. Records are `superseded` when replaced, and `revoked` when a human withdraws them. Either takes effect from the `date` of the record that did it: the record named in `superseded_by`, or in `revoked_by`. Authority covers what it decided before that date: a decision stays valid, and `crap check` warns that its authority later ended, when both the SIGH record and the decision record are dated before it. A decision dated on or after that date, or whose dates are not known, fails `crap check`. A SIGH record that was superseded or revoked still binds the text it decided: its digest must still match. Authority that was never valid, such as fabricated or mistaken authority, is revoked with `revocation: void`; every decision that relied on it fails `crap check`, and so does every record declassified by a revoked SIGH record. A revoked record without `revoked_by` is void too, because the date of its revocation is not known. A decision is decided again in a new, `active` SIGH record, dated on or after the end when that date is known, that names it in `decides`: an `acceptance`, `rejection` or `review` with a digest that matches the current Decision section, or a `decision` or `override` by ID. A delegation never decides a named decision again. The decision's `authority` is never overwritten, and its Revisions section records the new SIGH record.

## Binding approval to a decision

An approval applies to the decision it names and to the text the human saw. A SIGH record names the decisions it decides in `decides`, a list:

| Kind | `decides` |
|---|---|
| `acceptance`, `rejection` | Each decision as `<id>@sha256:<hex>`: its ID, `@`, and the [digest](#the-decision-digest) of its Decision section when the human decided it. Required for each decision it is the authority of. |
| `review` | Each decision as an acceptance lists it, when the review is the authority of an `accepted` or `rejected` decision. A review of a `proposed` decision, or of none, MAY list decisions by ID alone, or not at all. |
| `decision`, `override` | Each decision by its ID alone. Required for each decision it is the authority of. |
| `delegation` | Optionally, decisions by ID alone. A delegation covers decisions made after it, within its scope, so it need not list them. The list binds no text, and does not decide a decision again. |
| `objective`, `constraint` | No `decides`. They are context, not approval. |

Only the Decision section is bound. The other sections, such as Problem, Consequences and Revisions, stay editable: a change there needs no new SIGH record. A change inside the Decision section changes the digest, and `crap check` then fails until the text is restored, or a human decides the new text in a new SIGH record that supersedes the first and carries the new digest. The decision's Revisions section records the change and the new SIGH record. `crap accept <decision>` prints the `decides` entry for the current text, for the human's own record; it never writes a record.

### The decision digest

The digest is computed from the decision record's body, after the front matter:

1. Line breaks are normalised: CRLF, a lone CR, LINE SEPARATOR (U+2028) and PARAGRAPH SEPARATOR (U+2029) become LF.
2. Code fences are found. A fence opens on a line that starts with at most three spaces, then three or more backticks or tildes; a backtick fence whose info string holds a backtick is not a fence. It closes on a line that starts with at most three spaces, then at least as many of the same character, followed only by spaces and tabs. A fence that is never closed runs to the end of the body.
3. A level-2 heading is a line outside a fence that starts with at most three spaces and `##`, followed by the end of the line or a space or tab. Its text is the rest of the line without surrounding spaces and tabs, and without a closing run of `#` that follows a space or tab. No other Markdown form counts as a heading here.
4. The Decision section is the lines after the one level-2 heading whose text is `Decision`, up to the next level-2 heading, or the end of the body. A body with no such heading has no Decision section, and no digest matches it. Neither does a body with another heading that a reader could take for it: a second `## Decision`, or a level-2 heading, or a setext heading (a line of text outside a fence, underlined by a line of `=` or `-` with at most three spaces before it), whose text is `decision` once it is NFKC-normalised, case-folded, stripped of format characters (Unicode category Cf) and no-break spaces, trimmed, and stripped of trailing punctuation. For example `## decision`, `## Decision:`, or `Decision` with a zero-width space.
5. Spaces (U+0020) and tabs (U+0009) at the end of each line are removed. Blank lines at the start and the end are dropped. The lines are joined with LF, and the text ends with exactly one LF. A section with no text has no digest: nothing was decided.
6. The digest is `sha256:` followed by the lower-case hexadecimal SHA-256 of the text's UTF-8 bytes. No Unicode normalisation is applied.

For example, this body:

```markdown
## Evidence

None recorded.

## Decision

Keep audit logs for 7 days, then delete them.
Apply the same period in every environment.

## Consequences

Older logs cannot be recovered.
```

has the Decision section text, 90 bytes:

```text
Keep audit logs for 7 days, then delete them.\nApply the same period in every environment.\n
```

and the digest `sha256:ff1bf1da650752462bc2ef41b224dc030bc17d4cae82460674cb09cf03dccad8`. An acceptance of the decision `CRAP-0042` lists `decides: [CRAP-0042@sha256:ff1bf1da650752462bc2ef41b224dc030bc17d4cae82460674cb09cf03dccad8]`. With CRLF line endings, spaces at the end of a line, or more blank lines around the text, the digest is the same. With `365 days` in place of `7 days` it is `sha256:000ced3616cf28c85eb2665b201d14acd8327bc1ec1e2cb9c966469e6ed4c3b0`.

Only the literal Decision section is bound. Markdown outside it can still change what a reader sees as the decision: an HTML comment, a link reference definition used inside the section, or a hard line break, for example. Those are for review.

The binding is checked on the records as they are. An edit to the Decision section together with the SIGH record's digest leaves the two in agreement, so `crap check --since <rev>` compares them with an earlier revision, and reports a SIGH record that was edited after the fact, and a decision whose text changed with no new SIGH record to decide it ([history](governance.md#history)).

The digest shows that the text changed, not who changed it. It does not prove that a human gave the approval; reviewers check that the SIGH record is true.

## What `crap check` checks

Rule 2 is partly checkable. `crap check` ensures that an accepted or rejected decision names, in `authority`, a SIGH record of a kind that can decide, whose kind does not contradict the outcome, and that only decisions name an `authority`. A `proposed` decision may name an `objective`, `constraint`, `delegation` or `review`, as context. For the binding, it checks that:

- the authority names the decision in `decides`, unless it is a delegation;
- each entry has the form its kind needs, and names a decision;
- each digest of an `active` acceptance, rejection or review matches the decision's current Decision section, and so does the digest of a decision's own authority after it was superseded or revoked, unless another record has decided the decision again. Any other superseded or revoked SIGH record keeps the digest of what it decided then.

For rule 4, a decision's authority was given no earlier than the SIGH record's `date`, when the human acted, nor than the decision record's `date`, when the decision was written; the later of the two counts, for every kind. When the authority was superseded or revoked after that date, `crap check` warns. When it was superseded or revoked on or before that date, or a date is missing, the order cannot be shown and `crap check` fails: dates are days, and a record's `date` is when it was created, so a decision on the same day may have come after the change. A decision decided again as rule 4 describes is covered by the record that decided it again instead. The kind and polarity of the original authority are still checked.

In a store of format 0, the binding rules and a decision that relied on authority already superseded are warnings, so a store written before them keeps passing. From format 1 they are errors ([format](records.md#configuration)). The rest of rule 4 applies in every format: a revocation that is void, undated or not after the decision is an error, as every revocation was before, and authority that ended after the decision is a warning.

For the SIGH record named in `declassified_by`, `crap check` also checks that the record is not revoked, is of a deciding kind and is not the declassified record itself, and it warns when that SIGH record has been superseded ([governance](governance.md#inheritance)). Whether a delegation's scope really covers a decision is for reviewers to judge.
