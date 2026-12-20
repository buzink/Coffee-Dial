---
title: Verify the visible brew and remaining grams after a seeded save
author: RobertB
date: 2026-12-20
branch: codex/audit-night
id: l-d2958886
scope: repo
status: active
src: agent
touches:
  - tests/playwright/add-brew-happy-flow.spec.js
  - tests/fixtures/smoke-seed.json
  - tests/brew-stock.test.mjs
  - src/app/composition/app-composition.js
---

## Decided
Check that a saved brew appears in the table and that its bag shows the expected remaining grams. Keep a separate Firestore emulator check for transactions. The seeded browser has no live snapshot callback to update the table.

## Tried and ruled out
Checking the in-memory counts alone passed even while the new row was invisible and the old stock was still shown. The bag count changed, but neither visible result followed it. Legacy fixture field names also rendered missing weights and invalid times.

## Watch out
A successful seeded save exercises the form, not production permissions or real inventory concurrency.

In the code: tests/playwright/add-brew-happy-flow.spec.js, tests/fixtures/smoke-seed.json, tests/brew-stock.test.mjs and createE2EBrewsRepo in src/app/composition/app-composition.js. Run npm run test:smoke:e2e and npm run test:rules.
