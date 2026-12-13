---
title: "The brew graph sits in the Extraction section of the brew form, with the capture toggles below the scale buttons"
author: RobertB
date: 2026-12-13
branch: main
cost: { minutes: 4, tokens: 52884 }
id: l-31dfe999
scope: repo
status: active
replaces: l-dfb133b8
src: agent
touches:
  - src/app/pwa.js
  - src/features/brews/brews-form.view.html
  - src/styles/app.css
  - sw.js
  - src/features/scales/brew-coach.js
  - src/features/scales/scales.js
---

## Decided
- The graph and everything from the old graph dialog live in the Add/Edit brew form: the coach banner, the graph (full-width row under Temp), In/Ratio/Out, Time/Flow, First drip/Max flow/Avg flow, the Weigh/Timer/Reset buttons, then the Auto/Swirls/Pours/Coach toggles, then the pour/swirl log. One set of fields and buttons; the read-only card graph dialog and lab results are unchanged.
- On 2026-12-13 the user moved the toggles below the buttons, so on an iPhone the coach banner down to the buttons fits in one view while brewing.
- "Jump to graph after repeat" scrolls to the graph in the form; with an empty graph and no scale it opens Connect Devices with autoConnectScale (the Repeat click is the gesture Bluetooth needs).
- The user saw the switch tracks drop-shaped on the right. The track has invisible padding (2px across, 12px down) for a 44px tap area, and rounded-full is drawn on that padded box, so the visible track got 20x10px elliptical corners. It now has `border-radius: 12px / 22px`, which leaves a true 10px round end on the 40x20 track. All 20 switches in the app share this size.

## Tried and ruled out
- Checking "is the graph dialog visible" to decide whether Connect Devices starts scale 1: the graph is always in the form, so the plug button would start Bluetooth every time.

## Watch out
- The canvas is drawn at its on-screen width and the form is hidden while it loads a brew; a ResizeObserver on the canvas redraws it.
- Headless Playwright closes the page when requestDevice opens the Bluetooth chooser; stub navigator.bluetooth.requestDevice to test the Repeat chain.

In the code: brews-form.view.html (#brewCoach, #brewGraphPanel, .brew-scale-actions, .graph-toggle-grid, #graphEventLog), showBrewGraph in app-composition.js, openConnectDevicesModal in devices-modals.js, bindGraphControls in scales.js.
- Changing the switch padding or size means recomputing that radius: outer radius = visible radius + padding, per axis.

In the code: `.toggle-label.rounded-full` in src/styles/app.css.
