---
id: CRAP-R5867f808fa732d247e38aaec
type: decision
title: Check what changed since a revision before merging
status: proposed
date: 2026-12-21
classification: public
proposed_by: [agent]
authority: none
refs: []
evidence: []
---

# CRAP-R5867f808fa732d247e38aaec: Check what changed since a revision before merging

## Problem

`crap check` reads the files as they are now, so it cannot see change over time. These all leave records that are valid on their own, and `check` stays clean:

- a record deleted outright, with the commit that removes it reverted;
- a status moved backwards, such as an accepted decision set back to proposed;
- an accepted decision's text rewritten while the SIGH record that approved it is edited to match, so the digest agrees;
- an `authority:` replaced instead of decided again in a new SIGH record;
- an ID that once named one record reused for another;
- `publishable` widened in `config.json`, which publishes records nobody decided to publish.

A reviewer of a pull request also had no summary of which decisions had become accepted.

## Human contribution

On 21 December 2026, asked whether to start the next fix slices, the maintainer said:

> Start the slices now

The coordinating agent then asked whether `crap check` should be allowed to read Git history, with `check --since <rev>`, to catch removed records, reversed statuses and accepted text changed after acceptance, and whether removing a record should be an error. The maintainer answered: "Optional flag; removal is a warning". That was not the option the agents had recommended: the recommendation made removal an error. The maintainer chose to keep `--since` opt-in, documented as the pull-request CI step, and to make removal a warning.

## Agent contribution

A coordinating AI agent planned the work from an internal review of the tool and wrote the brief. An implementing AI coding agent built it: the history reader, the rules, the tests and the documentation. The reasoning here is the agents', not the maintainer's.

The implementing agent chose these details within the brief:

- One table of the statuses each status may move to, per record type, which the specification states and the check reads. A challenge that is resolved does not reopen; a deferred proposal may.
- That a SIGH record that existed at the revision is frozen in its `kind`, its Statement and its `decides` list, so that a human's quoted words and what they decided stay as they were while the record can be superseded. After review, the coordinating agent added the frozen fields below.
- That adding a `decides` list to a record that had none is the migration to approval binding, not an edit, when each entry names a decision whose `authority:` already named the record at the revision, and any digest is the digest of that decision's text then. The target decision must have been accepted, rejected or superseded then, so that a review that was only context cannot accept a decision through it. Without the exception, the change that added `decides:` to this store's SIGH records would fail its own history check. It is for the maintainer to confirm.
- That a re-decision keeps the decision's `authority:` where it was, as the specification says, so a change of `authority:` on a decision that was accepted, rejected or superseded is an error. The decision gaining the authority that accepts it is not.
- That an ID counts as reused when its type changes, or when its date and the words of its title both change. A retitle alone is an edit, and a date changed alone is not a reuse, though it is frozen. An ID reused on the same day for a record of the same type, with a retitle, is not detected. The rule was chosen to give no false report for an ordinary edit.
- That the accepted summary is a new `info` severity, reported apart from the problems and outside the exit code, and that it also lists a decision decided again, which is the reviewer's interest.
- That the earlier stores are read with `git ls-tree -r --name-only -z` and one `git cat-file --batch` process, with `git rev-parse` to find the repository and resolve the revision to one commit. Git is run without a shell, from the tool's own folder with `-C`, with the variables that choose a repository removed.

The coordinating agent made these corrections after an independent review, and they have not been put to the maintainer:

- A decision that was accepted, rejected or superseded keeps the text that was decided, whatever its status is now. Superseding a decision while rewriting its Decision section, under a delegation or an override, passed the first version.
- The fields that carry authority are frozen once set, as `history.frozen`: `by`, `date`, `revocation`, `revoked_by` and `superseded_by` of a SIGH record, the Scope of a delegation, and the `date` of a decision. The Scope of other kinds stays editable, and a resolved challenge cannot reopen.
- A store that is gone, moved or without its `config.json` is reported as removed, with its record count, and a store with no counterpart at the revision gets `history.store`. Records are matched by ID across stores, so a store that moved with its records is compared. Without `--all`, only the main store is considered, in the way the CLI design describes.
- A store that is a repository of its own, such as a submodule, stops the check with `history.unavailable`.

## Alternatives

- Make removal an error. The agents' recommendation, rejected by the maintainer's answer.
- Check history on every run. Rejected by the maintainer's answer: `--since` is opt-in.
- A Git merge driver or hook. Rejected by the agents: they are configured per clone, are invisible, and cannot see a deletion.
- Read the history through Git's object database directly, or through a Git library. Rejected: no dependencies, and plumbing commands are enough.
- Read each record with its own `git show`. Replaced by one `git cat-file --batch` process after review.
- Compare every historical revision, to find any reused ID. Left out: it needs the whole history, which a shallow clone lacks. Only the given revision is read.
- Detect semantic conflicts, such as two decisions on the same subject. Left out; reviewers judge them.

## Challenges

None recorded.

## Evidence

No EV record. Observed by the implementing agent and not yet checked by a human: tests on real Git repositories, each written for one case: a revert that deletes a record, a rename that keeps its ID, an accepted decision set back to proposed, turned into a rejected one, a revoked SIGH record made active, a withdrawn evidence record made current and a superseded decision made accepted; a decision's text and the SIGH record's digest changed together; a decision rewritten while it is superseded, under a delegation and under an override; a SIGH record's Statement and kind edited; an `authority:` replaced; an ID reused for another type, and with another date and title, and a date or a title changed alone; each frozen field; a review that was only context made to accept a decision through the migration exception; a nested store moved, deleted and stripped of its `config.json`; a store that is a repository of its own; a `git.cmd`, `git.bat`, `git.com` and `git.exe` in the project and in the store, none of which runs; `GIT_DIR` and its relatives pointing at another repository; `publishable` widened and `public` withdrawn; a legitimate re-decision with a new SIGH record, which passes and is listed; an editorial change, which passes; the migration to `decides:`; a nested store with `--all`; and a revision that does not resolve, a project outside Git and a shallow clone, each with exit 2 and no stack trace. Run against this repository, `check --links --all --since main` reports no problem. Measured on one machine, Windows 11 with Node.js 26.15.0 and Git 2.56.1, on a generated store of 2,000 evidence records committed in one commit, a plain `check` took 0.52 s and `check --since` of that commit 1.6 s, the same in three runs. The extra second is the Git processes and the parsing of the earlier records; it is the measurement of one run on one machine, not a guarantee.

## Decision

`crap check --since <rev>` compares the store with the store at a Git revision, which it reads with `git ls-tree` and `git show`. It reports a removed record as a warning, `history.removed`; a status regression, a decided decision whose text changed with no new SIGH record to decide it, an edited SIGH record, a replaced `authority:` and a reused ID as errors; `publishable` widened as a warning; and each decision that became accepted or rejected, with its digest, as a note that never changes the exit code. A revision that cannot be read stops it with `history.unavailable` and exit 2. It is opt-in, and is documented as the step for a pull request in CI. There is no merge driver and no hook. The [governance specification](../../docs/spec/governance.md#history) states the rules and [the CLI design](../../docs/cli.md#checking-history) the command.

## Consequences

A pull request can be checked for what it changes in the history of the records, and a reviewer gets the list of decisions it accepts, with digests. `check` without `--since` is unchanged. The check needs Git and the history of the revision: a shallow clone must be deepened first. It reads the earlier records in one Git process, so a very large store is slower with `--since`: about one second more for 2,000 records on the measuring machine. It shows that a record changed, not that the change was wrong, and a human still reads the SIGH record that decided it. A history that is rewritten changes what a revision holds.

Left for the maintainer:

- The store-move and frozen-field rules are the coordinating agent's corrections after review. They have not been put to the maintainer.
- Removal stays only a warning, as the maintainer chose: `history.removed` and `history.store` do not fail a check, so a reviewer must read them. A record removed in one pull request and created again in another escapes the later comparison.
- Lowering a record's classification is not reported here. It belongs to the work on declassification.
- Whether the migration exception for adding `decides:` to an existing SIGH record is acceptable.
- Whether the Scope of SIGH records other than a delegation should be frozen too. It is not, so that a human can clarify it.
- Running the check on pull requests is a later change to the continuous integration, which needs the maintainer's say.

## Revisions

None recorded.
