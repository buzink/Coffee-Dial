---
title: Leonardo requires an explicit private generation flag and returns validation errors under HTTP 200
author: RobertB
date: 2026-12-20
branch: codex/audit-night
id: l-ca353ddc
scope: repo
status: active
src: agent
touches:
  - docs/technical-audit.md
  - src/features/ai-import/bg-removal.js
  - tests/playwright/leonardo.spec.js
---

## Decided
Send an explicit false boolean for public even with ephemeral enabled. Check for error arrays before parsing images. Keep error text allowlisted.

## Tried and ruled out
Trying different result wrappers could not recover the photo. Replaying a saved response offline confirmed a BAD_REQUEST with statusCode 400 and message "public must be boolean" despite HTTP 200.

## Watch out
A rejected generation has no PNG. Replaying its response verifies error handling only. Avoid further paid calls without approval.

In the code: src/features/ai-import/bg-removal.js and tests/playwright/leonardo.spec.js
