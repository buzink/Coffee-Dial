---
title: "A brew keeps its own copy of the recipe it followed, separate from the steps the scale recorded"
author: RobertB
date: 2026-12-12
branch: main
cost: { minutes: 51, tokens: 610922 }
id: l-0042fd5d
scope: repo
status: active
src: agent
touches:
  - docs/recipes-design.md
  - src/features/recipes/recipe-model.js
  - src/features/recipes/recipes.view.html
  - src/features/recipes/recipes.js
  - src/features/recipes/recipes.mount.js
  - cloud/mcp-server/src/store.js
  - src/features/scales/scales.js
  - ".github/workflows/deploy-mcp-server.yml"
---

## Decided
- Recipes are a page like Gear (users/{uid}/recipes). A brew links one recipe with `recipeId` and stores a copy in `recipe` (name, method, dose, water, grind, temp, steps) at save time, so editing or deleting the recipe never changes what an old brew aimed for. The brew graph, brew card graph and Moments draw that copy as target bands and a dashed target-weight line.
- Picking a recipe in the brew form overwrites method, gear, dose, water, grind and temp, with an Undo toast; "No recipe" only removes the link. A recipe without gear keeps the gear already chosen.
- Followers can read recipes (same rule as gear); a friend's copy reads the live recipe and falls back to the copy on the brew/Moment. Gear links are dropped on copy.
- Full design and the reasons per choice: docs/recipes-design.md.
- The GitHub workflow that deploys the MCP server to Cloud Run had never succeeded; earlier revisions were deployed by hand. On 2026-12-12 the user chose to give the deployer the missing rights instead of deploying by hand, so every push to the MCP server folder now deploys it.
- Narrowest rights picked: upload rights on the one Cloud Run source bucket only, not storage admin on the whole project.

## Watch out
- `recipeSteps` on a brew already means the pours and swirls the scale recorded. Never store recipe steps there; the recipe copy lives in `recipe.steps`.
- The brews table column and the In/Ratio/Out block in the brew form are also called "Recipe" in the existing UI (handleRecipeInput, brew-csv-recipe.js). That is dose/ratio, not this entity.
- "Brew this" opens Add brew, which resets the form after it mounts. The recipe is picked in the field's clear() (called from resetFormState) via a pending id, not right after opening.
- The Firestore rules folder is gitignored: the new `recipes` rule in cloud/firebase-config/firebase-firestore.rules ships only when deployed by hand.
- The MCP server only touches collections listed in DATA_COLLECTIONS (cloud/mcp-server/src/store.js); `recipes` was added there.

In the code: src/core/recipe-model.js (model, target series), src/features/recipes/ (page, sheet, brew form field), src/features/scales/scales.js (setTargetRecipe, bands and line in renderGraphTo).
- A new Claude session only sees new MCP tools after a reconnect of the coffee-dial server (/mcp → Reconnect); the tool list is fetched at session start.
- The Firebase CLI login can expire while gcloud still works; the Firestore rules can then be released through the Firebase Rules API with the gcloud token (needs the x-goog-user-project header).

In the code: .github/workflows/deploy-mcp-server.yml. Deployer: github-function-deployer service account. Rights added: roles/iam.serviceAccountUser on coffee-dial-mcp service account, roles/storage.objectAdmin on bucket run-sources-coffee-dial-buzink-us-central1, roles/cloudbuild.builds.editor on the project.
