---
title: A missing save confirmation calls for a server check before manual retry
author: RobertB
date: 2026-12-20
branch: codex/audit-night
id: l-67f3ba22
scope: repo
status: active
src: agent
touches:
  - docs/technical-audit.md
  - index.html
  - scripts/serve-preview.mjs
  - src/app/composition/app-composition.js
  - src/features/brews/brews-actions.js
  - src/features/brews/brews-form-modal.js
  - src/features/brews/brews.repo.js
  - sw.js
  - tests/brew-stock.test.mjs
  - tests/playwright/add-brew-happy-flow.spec.js
---

## Decided
Robert chose manual recovery. Keep the submitted transaction per account before network I/O, including reserved IDs. Check the server on reconnect. A committed brew with a missing acknowledgement must not consume stock again. A changed edit needs review.
## Tried and ruled out
Automatic replay can silently apply old intent. Keeping only an open form loses the brew on reload. The first reload test returned a 404 because navigation canonicalizes index.html to the directory root.
## Watch out
In the code: src/features/brews/brew-drafts.js and brews.repo.js handle the full form only. scripts/serve-preview.mjs must serve the root route for reload tests. A seeded reload tests browser persistence, not a real Firestore outage.
