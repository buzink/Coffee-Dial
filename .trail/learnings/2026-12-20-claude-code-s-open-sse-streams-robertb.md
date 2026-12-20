---
title: "Claude Code's open SSE streams on the MCP server keep Cloud Run billed around the clock"
author: RobertB
date: 2026-12-20
branch: main
cost: { minutes: 1, tokens: 3688 }
id: l-cc586cea
scope: repo
status: active
src: agent
touches:
  - cloud/mcp-server/src/app.js
---

## Decided
Diagnosed on 2026-12-20 after an unexpectedly high Google Cloud bill. The coffee-dial MCP connector was switched off in Claude Code (user config) and in claude.ai until the server is fixed.

## Watch out
- Each Claude Code session opens a `GET /mcp` stream and holds it until the Cloud Run request timeout (~300 s), then reconnects. About 140 such streams an hour kept at least one instance billed 24/7 (~85,000 billable instance-seconds a day, ~1.4M seconds since the server went live on 2026-11-26), while real tool calls were only a few dozen POSTs a day.
- Cloud Run bills for the whole duration of an open request, so scale-to-zero never happens while any session holds a stream. Other services and Firestore reads were negligible.

In the code: `handleMcp` in cloud/mcp-server/src/app.js passes GET requests to `StreamableHTTPServerTransport.handleRequest`, which opens the SSE stream. Likely fix: answer `GET /mcp` with 405 before the transport (the server is stateless and never pushes). Check with the Monitoring metric run.googleapis.com/container/billable_instance_time grouped by service_name.
