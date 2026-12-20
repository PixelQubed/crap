---
id: PISS-0005
type: proposal
title: Let users opt projects in or out of CRAP
status: open
date: 2026-12-20
classification: public
origin: human-specified
verification: unverified
refs: [SIGH-0016, PISS-0001, CRAP-0006]
evidence: []
---

# PISS-0005: Let users opt projects in or out of CRAP

## Proposal

The owner's requirement is quoted in [SIGH-0016](../sigh/SIGH-0016-integrations-let-users-opt-in-or-out.md). Claude drafted the design below from it, as coordinator. The reading of the requirement, and the reasons given here, are Claude's unless they quote the owner.

An integration that makes agents use CRAP, starting with the planned Pi plugin, has a global setting with two modes:

| Mode | Effect |
|---|---|
| **opt-out** (default) | CRAP is used in a project unless the user has opted that project out |
| **opt-in** | CRAP is used only in projects the user has opted in |

The agent asks once per project:

- **Setting up a new project:** whether the user wants to opt out.
- **Adding an existing project:** whether the user wants to opt in.

The answer is remembered for that project and can be changed later. A choice recorded for a project overrides the global mode.

Claude's proposals for applying this:

- **The choice is the user's, not the repository's.** It lives in the user's own integration settings, outside the project. In a collaborative project, opting in or out changes nothing for collaborators, and opting out leaves no CRAP files behind.
- **An existing `crap/` folder does not opt anyone in.** It only means someone on the project uses CRAP. The user's own choice still decides whether their agent records.
- **The `crap` command is unaffected.** It stays a plain tool that anyone can run. The setting governs only whether agents record without being asked.
- **Decisions about the choice itself need no records.** Opting in or out is a preference, not an architectural decision.

## Rationale

The owner's reason, from SIGH-0016: "not everyone will want to use it in collaborative projects with other people."

Claude's reasons for the details:

- Keeping the choice outside the repository respects collaborators who never agreed to CRAP.
- Asking at setup and when adding a project puts the question at the one moment the user is already deciding how a project is run, so it is not a recurring prompt.

## Assumptions

- "Setting up a new project" means creating a project from nothing. "Adding a new project" means bringing an existing repository, often someone else's or a shared one, into the user's environment.
- In the default opt-out mode, the asks still apply. A new project starts opted in and the user may opt out. An added project starts opted out and the user may opt in. This was Claude's reading of the requirement. The owner confirmed it ([SIGH-0016](../sigh/SIGH-0016-integrations-let-users-opt-in-or-out.md)).

## Validation

- Done: the owner confirmed the reading above on 20 December 2026.
- In the plugin's tests:
  - each mode, and an explicit per-project choice that overrides it;
  - an added project with an existing `crap/` folder stays opted out until the user opts in;
  - opting out creates no files in the project.

## Outcome

Open. The owner has confirmed the requirement's reading. Building it waits on the Pi pilot's trial ([PISS-0001](PISS-0001-pi-integration-design.md)), and on the owner authorising a plugin.
