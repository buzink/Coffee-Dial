---
title: The brew coach follows the scale timer and sits above the graph in the brew form
author: RobertB
date: 2026-12-13
branch: main
cost: { minutes: 5, tokens: 180958 }
id: l-a56146fe
scope: repo
status: active
src: agent
touches:
  - src/features/scales/brew-coach.js
  - src/styles/app.css
---

## Decided
- The user asked for a "brew coach" toggle next to Auto/Swirls/Pours that, from the linked recipe, tells you a few seconds ahead what to do (start a pour, open the valve). They wanted one fixed, coloured toast with the running time very large, never covering the graph or the scale buttons. It is an in-flow banner right above the graph, not a floating toast, so it can never overlap either.
- The toggle is disabled and shown off while no recipe with steps is linked; the user's choice is kept and comes back when a recipe is picked. It is saved per method with the other capture toggles (`coach` in the graph toggle prefs).
- It runs on the scale's live timer (the same clock as the Time field and the graph), so without a connected scale the banner stays on "Start the timer".
- Phases and colours: ready (neutral), 5 s before a step (amber, pulsing), step under way (green), waiting between steps (blue), done (grey). Steps that start at the same second are announced together ("Close valve + Pour to 280 g"); a zero-length custom step like "Close valve" would otherwise only flash by.
- Water steps say the scale weight to pour to (cumulative), not the step's own amount. Drain/steep say "Open the valve" / "Close the valve and steep" for Hario Switch and Clever.

## Watch out
- In screenshots the banner's colour can look wrong: it has a 0.3 s colour transition. Wait before checking the computed colour.

In the code: src/features/scales/brew-coach.js (step logic and banner), scales.js (syncCoachToggle, brewCoach.update in updateLiveTime/resetLiveTimer/setTargetRecipe), #brewCoach and #graphCoachToggle in brews-form.view.html, .brew-coach styles in src/styles/app.css.
