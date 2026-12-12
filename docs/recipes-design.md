# Recipes: design

Coffee Dial gets **Recipes** as a new entity with its own page, like Gear. A recipe has a name, a description, a link, a brew method, a dose, total water, a grind hint, a recipe temperature, linked gear items and an ordered list of timed **steps** (bloom, pour, swirl, drain, drawdown, steep, custom). A brew can link the recipe it followed. When you pick a recipe in the brew form, it fills in the method, gear, dose, water, grind and temperature, with an undo option. The brew stores a copy of the recipe. Its graph draws that copy as the target: step bands plus a dashed target-weight line, next to the steps the scale recorded. Recipes are stored per user and followers can read them. A friend can copy a recipe from your shared brew or Moment into their own library. The MCP server gets `list_recipes` and `upsert_recipe`. The first recipes are entered by hand. Your two examples (Lance Hedrick's "Gong Fu" Hario Switch and Tetsu Kasuya's Switch Hybrid) are added through the MCP server after the build, and you check them.

## Terms

- **Recipe**: a saved brewing method a user can reuse. It holds a name, description, link, method, dose, water, grind, temperature, linked gear and an ordered list of steps.
  *Avoid:* profile; method (that is the brew method field: V60, Switch…).
- **Step**: one timed action inside a recipe: bloom, pour, swirl, drain, drawdown, steep or a custom step. It has a start time, an optional end time, an optional temperature override, an optional water amount (bloom/pour only) and a description.
  *Avoid:* event, phase.
- **Recorded steps**: the pours and swirls the scale captured during an actual brew. They are already stored on a brew as `recipeSteps` and drawn on the brew graph.
  *Avoid:* "recipe steps" in UI text. The new recipe data must **not** reuse the field name `recipeSteps`.

## Why

You want to keep coffee recipes in the app as a first-class entity, the way Gear works. A recipe has a name, description, link, linked gear items and steps. Steps are blooms, pours, swirls, drains, drawdowns, steeps and custom steps. Each step has a start time, an optional end time (in minutes and seconds), a temperature and a description. Your examples are Lance Hedrick's "Gong Fu" Hario Switch recipe and the Switch Hybrid recipe by Tetsu Kasuya.

## Locked decisions

### 1. A brew links a recipe, prefills from it, and shows it on the graph (Q1)

| Option | User experience | Technical correctness | Risk | Cost |
|---|---|---|---|---|
| A. Standalone library only | mixed | good | good | good |
| B. Brew links one recipe (`recipeId`), picking prefills method and gear | good | good | mixed | good |
| **C. As B, plus the recipe's steps drawn on the brew graph as a target next to the recorded steps** | good | mixed | mixed | mixed |

**Decision: C.** A brew can link one recipe. Picking it in the brew form prefills the form (see Q8). The brew graph draws the recipe as the target (see Q5).

Rejected:
- **A** lost because a recipe you can't use while brewing is only a bookmark. You couldn't see which recipe gave your best cups.
- **B** was my recommendation. It stores the same link and could have taken C later. You chose to build the graph comparison now. C gives up some technical correctness and cost: the graph code gets a second set of series, and the step types of a recipe are not the same thing as the scale's step detection.

### 2. A recipe carries method, dose, water and grind (Q2)

| Option | User experience | Technical correctness | Risk | Cost |
|---|---|---|---|---|
| **A. Brew method (same list as the brew form)** | good | good | good | good |
| **B. Dose (g) and total water (g), with the ratio shown** | good | good | good | good |
| **C. Grind setting (free text)** | good | mixed | good | good |
| D. Author/source name, separate from the link | mixed | good | good | good |

**Decision: A, B and C.** Method uses the same option list as the brew form's Method field. Dose and water are numbers in grams, and the form shows the ratio (1:x) computed from them. Grind is free text, because a setting only means something for one grinder.

Rejected:
- **D (author)** lost because putting the name in the title ("Gong Fu – Lance Hedrick") plus the link covers it.

### 3. Bloom and pour steps carry an optional water amount (Q3)

| Option | User experience | Technical correctness | Risk | Cost |
|---|---|---|---|---|
| A. No water field; amounts in the description | poor | mixed | good | good |
| **B. Optional water amount (g) per step, bloom and pour only** | good | good | good | good |
| C. Optional cumulative target weight per step | mixed | good | mixed | good |

**Decision: B.** The amount is per step ("pour 60 g"). The form shows the running total next to it, and the graph's target line uses that total.

Rejected:
- **A** lost because the app could not check totals or draw a target line.
- **C** lost because editing one step would change the meaning of every later one.

### 4. A brew stores a copy of the recipe at save time (Q4)

| Option | User experience | Technical correctness | Risk | Cost |
|---|---|---|---|---|
| A. Live link only; recipes archive-only | mixed | poor | mixed | good |
| **B. Link plus a copy of the recipe's steps and numbers on the brew; the graph uses the copy** | good | good | good | mixed |
| C. Versioned recipes; the brew links a version | mixed | good | mixed | mixed |

**Decision: B.** A brew stores `recipeId` and a copy of the recipe as it was when the brew was saved: name, method, dose, water, grind, temperature and steps. The graph target, the brew details and Moments use the copy. The link is used to filter brews by recipe, to count brews per recipe and to open the current recipe. The copy is refreshed whenever the brew is saved with a recipe picked. A brew whose recipe was deleted keeps its copy and shows the recipe name from it.

Rejected:
- **A** lost because editing a recipe would rewrite what old brews appear to have followed.
- **C** gives the same honesty but needs a version picker and a history UI. Its weakest axis is cost: each linked brew stores its own copy of the steps, a few hundred bytes.

### 5. Recipes are private but readable by followers, and can be copied from a shared brew or Moment (Q12)

| Option | User experience | Technical correctness | Risk | Cost |
|---|---|---|---|---|
| A. Private per user, like gear | mixed | good | good | good |
| **B. Private, plus friends can see recipes on a shared brew/Moment and copy them (gear links dropped on copy)** | good | mixed | mixed | good |

**Decision: B.** A friend who sees your brew or Moment with a linked recipe can view it and copy it into their own recipes. A copy is a new recipe in their library. Its gear links are dropped, because your gear ids mean nothing in their account.

Rejected:
- **A** was my recommendation, for simplicity. You chose sharing now. B gives up some technical correctness and risk: there is a copy flow to build, and the gear links don't carry over.

### 6. A friend's copy comes from a live read of your current recipe (Q13)

| Option | User experience | Technical correctness | Risk | Cost |
|---|---|---|---|---|
| A. From the recipe copy in the brew/Moment snapshot | good | good | good | good |
| **B. Live read of the owner's current recipe (Firestore rule for followers)** | mixed | mixed | poor | good |

**Decision: B.** Copying reads `users/{ownerUid}/recipes/{recipeId}`. The new `recipes` subcollection gets the same rule as `gear`: `allow read: if canReadProfile(userId); allow write: if isOwner(userId);`. If the recipe no longer exists, the copy falls back to the brew's own recipe copy (Q4).

Rejected:
- **A** was my recommendation. It copies exactly what the friend saw and needs no new rule.

The ratings for B were made before checking the rules. Followers can already read `gear`, `beans`, `coffees` and `brewGraphs`, so a `recipes` subcollection with the same rule follows the existing pattern. B's real risk is lower than "poor": it shares no data beyond what followers already see. What remains is that the friend may get a newer version than the one on the Moment.

## Routine choices

- **Graph (Q5): B.** Each step is a shaded band along the time axis, labelled with its type, or with its name for a custom step. A dashed target-weight line rises during each bloom and pour to the running water total and stays flat between them. Both are drawn next to the recorded steps and the real weight curve. A live "ahead/behind" readout while brewing is out of scope; that would be a separate guided-brew feature.
- **Step editor (Q6): B.** The recipe form has a list of step rows: type picker, start and end as mm:ss, water, temperature override and description. You can add and delete rows. Steps are always sorted by start time and can't be dragged. Times are entered as mm:ss and stored as whole seconds, the same as the brew form's Time field.
- **Temperature (Q7): C.** One recipe-level temperature in °C, plus an optional override per step. In the editor a step without an override shows the recipe temperature greyed out. The recipe temperature is what fills the brew form's Temp field, which takes a °C number only.
- **Picking a recipe in the brew form (Q8): B.** A Recipe field sits near Method in Add brew and Edit brew. Picking a recipe overwrites method, gear, dose, water, grind and temperature, and shows an undo toast that restores the previous values. Clearing the Recipe field removes the link but leaves the values. Gear selection follows the existing method filter. Only gear the user owns can be prefilled, and archived gear is skipped.
- **Recipes page (Q9): A, B, C and D**, on top of what the Gear page has (cards and table, My/all filter, archiving):
  - per recipe, the number of brews and the average rating, from brews that link it;
  - a filter by brew method;
  - a compact step timeline on each card;
  - a "Brew this" button that opens Add brew with the recipe picked, which triggers the Q8 prefill.
- **Getting recipes in (Q10): A.** Manual entry only in v1. After the build, the two examples are entered through the MCP server as your recipes, and you check them. There is no AI import from a link and there are no built-in starter recipes in v1.
- **MCP server (Q11): A.** `cloud/mcp-server` gets `list_recipes` and `upsert_recipe`, following the gear tools. Brew output includes the linked recipe's name. `get_analysis` can then group ratings by recipe.
- **Fields per step type (Q14): B.** Every type has start, end, temperature override and description. Bloom and pour also have water. Custom also has a name, for example "Close valve" or "Stir".

## Verified facts

- In the code, gear is the `gas` feature (`src/features/gas`: `gas.controller.js`, `gas-card.js`, `gas-table.js`, `gas.mount.js`). It is stored in the Firestore subcollection `users/{uid}/gear`. Its fields are `name`, `type`, `price`, `methods[]`, `archived` and `purchasedDate` (see `gearOut` in `cloud/mcp-server/src/entities.js`).
- Brews already have a field `recipeSteps` holding the **recorded steps**: pours and swirls with `startMs`, `endMs`, weight and flow, from `getRecipeSteps`/`setRecipeSteps` in `src/features/scales/scales.js`. The brew graph (`renderGraphTo`), the brew cards (`brews.vm.js`) and Moments (`gallery.js`) draw them. The new recipe copy on a brew needs a different field name, for example `recipeId` plus `recipe` (the copy).
- Gear options in the brew form are filtered by method (`filterGearOptionsForMethod` in `src/features/brews/gear-options.js`). The Add/Edit brew form and Quick edit each have their own copy of the gear-picker code.
- Firestore rules are in `cloud/firebase-config/firebase-firestore.rules`. Followers (`isFollowerOf`) can read a user's `coffeeTypes`, `coffees`, `brewGraphs`, `beans` and `gear` through `canReadProfile`.
- The MCP server registers its tools in `cloud/mcp-server/src/tools.js`, with entity logic in `cloud/mcp-server/src/entities.js`.
- Project rules that apply to the build: raise the `sw.js` version and add new files to its file list; use only Tailwind classes already in the built stylesheet, with new styles in `src/styles/app.css`; no backwards compatibility code; `index.html` and `shell.view.html` each hold a copy of the header, so the new nav item goes in both.

## Risks

- **Field name clash:** reusing `recipeSteps` for recipe data would break the recorded steps on existing brews. Keep the names separate.
- **Graph complexity:** the graph gets bands and a target line on top of weight, flow and recorded steps. Bands and labels can get crowded on a phone for an eight-step recipe.
- **Overwrite on pick:** picking a recipe overwrites typed values. The undo toast is the only guard.
- **Live read when copying:** a friend may copy a newer version of the recipe than the one shown on the Moment. A deleted recipe falls back to the brew's copy.
- **Gear links don't travel:** copied recipes lose their gear links, and the prefill only uses the user's own active gear.
- **Unverified example data:** the exact numbers of the Gong Fu and Switch Hybrid recipes must come from their sources, and you check them after entry.

## Deferred

None.

## Open threads

- AI "Import from link", built-in starter recipes and a live guided-brew mode (ahead/behind while brewing) were named as possible later features. Nothing was decided about them.
