---
id: SIGH-0016
type: authority
title: Integrations let users opt in or out
status: active
date: 2026-12-20
classification: public
kind: constraint
by: owner
refs: [PISS-0005, PISS-0001, SIGH-0015]
---

# SIGH-0016: Integrations let users opt in or out

## Statement

The owner, 20 December 2026, after the Pi pilot was applied:

> Also the pi plugin is going to require settings to add global opt in rules or global opt out rules for using CRAP since not everyone will want to use it in collaborative projects with other people. Opt out should be the default though and the agent should ask the user if they want to opt out when setting up a new project and when adding a new project the user should be asked if they want to opt in.

Claude then set out its reading in [PISS-0005](../piss/PISS-0005-let-users-opt-projects-in-or-out-of-crap.md):

- a new project, started from nothing, begins opted in, and the agent asks whether to opt out;
- an added project, an existing and often shared repository, begins opted out, and the agent asks whether to opt in;
- both questions apply in the default opt-out mode.

The owner replied:

> Yes, that's right

## Scope

A requirement for any future Pi plugin, and through [PISS-0005](../piss/PISS-0005-let-users-opt-projects-in-or-out-of-crap.md) a proposed rule for integrations generally. It does not authorise building the plugin. That still waits for the pilot's trial ([SIGH-0015](SIGH-0015-owner-approves-the-pi-pilot.md)).
