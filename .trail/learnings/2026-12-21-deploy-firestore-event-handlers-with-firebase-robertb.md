---
title: Deploy Firestore event handlers with Firebase CLI so the document path reaches the handler
author: RobertB
date: 2026-12-21
branch: codex/audit-release
cost: { minutes: 1, tokens: 5972 }
id: l-8fb76b06
scope: repo
status: active
src: agent
touches:
  - docs/technical-audit.md
  - scripts/staging-config.mjs
  - tests/staging-config.test.mjs
  - cloud/mcp-server/src/app.js
  - cloud/mcp-server/test/accounts.test.js
  - cloud/monitoring/budget.template.json
  - index.html
  - scripts/serve-preview.mjs
  - src/app/composition/app-composition.js
  - src/features/brews/brew-drafts.js
---

## Decided
Use a scoped Firebase CLI deployment for syncMomentCommentBadge and notifyOnCommentCreated because it restored the typed Firestore payload in staging. Resolve the IDs from the document path so both handlers can run when event params are absent.

## Tried and ruled out
Updating the triggers with gcloud still failed with missing identifiers after the path parser was added. The two-account retest after Firebase deployment updated the unread badge and Firebase Cloud Messaging accepted one send.

## Watch out
A successful Firebase Cloud Messaging response confirms service acceptance. Check the recipient browser separately for display. Review the Artifact Registry cleanup policy added by Firebase CLI.

In the code: cloud/google-cloud-functions/notifications-function-source/comment-event.js resolves IDs for both Firestore handlers.
