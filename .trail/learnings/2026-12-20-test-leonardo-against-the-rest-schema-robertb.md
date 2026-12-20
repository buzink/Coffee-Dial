---
title: Test Leonardo against the REST schema as well as the migration example
author: RobertB
date: 2026-12-20
branch: codex/audit-night
id: l-c1c0e0cb
scope: repo
status: active
src: agent
touches:
  - src/features/ai-import/bg-removal.js
  - tests/playwright/leonardo.spec.js
---

## Decided
Check the root results array first. The official REST response schema at https://docs.leonardo.ai/reference/createsyncgeneration places results and cost at the root, while the migration guide shows a generateSync wrapper.
## Tried and ruled out
A wrapper-only mock passed even though two real requests failed in the client. The second returned HTTP 200 without the expected wrapper. The raw body was not retained, so the exact live shape remains unconfirmed.
## Watch out
Do not repeat a paid generation automatically after a parsing error. Never log the full response, image data, signed URL or key.

In the code: src/features/ai-import/bg-removal.js and tests/playwright/leonardo.spec.js
