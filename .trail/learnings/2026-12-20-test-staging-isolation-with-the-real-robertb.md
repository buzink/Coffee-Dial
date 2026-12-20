---
title: Test staging isolation with the real project name because it starts with the production ID
author: RobertB
date: 2026-12-20
branch: codex/audit-night
id: l-f2ff8b8c
scope: repo
status: active
src: agent
touches:
  - docs/technical-audit.md
  - scripts/staging-config.mjs
  - tests/staging-config.test.mjs
---

## Decided
Validate the project and sender as a pair and check for stray production references outside the replaced Firebase configuration. Test both entry points.
## Tried and ruled out
The original substring check passed with demo-staging but rejected the actual staging project. Removing the production check would miss stray references.
## Watch out
In the code: scripts/staging-config.mjs and tests/staging-config.test.mjs. A temporary build with a synthetic push key verifies isolation only. Use a separate staging push key before publication.
