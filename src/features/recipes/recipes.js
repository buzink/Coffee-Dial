// Recipes: a page like Gear, a sheet to view and edit one recipe with its timed steps, the Recipe
// field in the brew form (picking a recipe fills method, gear, dose, water, grind and temp, with
// undo), and copying a friend's recipe into your own library. Design: docs/recipes-design.md.
import {
    RECIPE_METHODS,
    STEP_TYPES,
    buildBrewRecipeCopy,
    formatMinSec,
    normalizeRecipe,
    normalizeRecipeSteps,
    parseMinSec,
    recipeRatio,
    resolveStepEnds,
    stepLabel,
    stepTypeHasWater,
    stepWaterTotal
} from '../../core/recipe-model.js';

const esc = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

const fmtNum = (value, digits = 1) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return '';
    const f = 10 ** digits;
    return String(Math.round(n * f) / f);
};

const isSafeLink = (value) => /^https?:\/\//i.test(String(value || '').trim());

const BREW_FORM_FIELDS = ['method', 'methodOther', 'inputWeight', 'inputYield', 'grind', 'tempNumeric'];

export const createRecipesFeature = ({
    dataService,
    getCurrentUser,
    getCurrentView,
    getGasItems,
    getBrews,
    openAppConfirm,
    showToast,
    getCoffeeScale,
    setSelectedBrewGearIds,
    getSelectedBrewGearIds,
    openAddBrew,
    changeView
} = {}) => {
    const { db, collection, doc, addDoc, updateDoc, deleteDoc, getDoc, onSnapshot } = dataService || {};

    const recipesByUid = new Map();
    const unsubscribeByUid = new Map();
    let seeded = false;
    let sheetState = { recipeId: null, ownerUid: null, mode: 'view', draft: null };
    let brewFormCopy = null;
    let pendingBrewRecipeId = null;
    let undoTimer = null;
    let boundPage = false;
    let boundSheet = false;
    let boundBrewField = false;

    // ---- data ---------------------------------------------------------------------------------

    const myUid = () => getCurrentUser?.()?.uid || '';
    const viewUid = () => {
        const view = getCurrentView?.();
        return !view || view === 'mine' ? myUid() : view;
    };
    const isMineView = () => viewUid() === myUid();
    const recipesFor = (uid) => recipesByUid.get(uid) || [];
    const getMyRecipes = () => {
        ensureSubscribed(myUid());
        return recipesFor(myUid());
    };
    const findRecipe = (uid, id) => recipesFor(uid).find((recipe) => recipe.id === id) || null;

    const onRecipesChanged = (uid) => {
        if (uid === viewUid() && isPageVisible()) renderPage();
        if (uid === myUid()) refreshBrewRecipeOptions();
        if (sheetState.recipeId && sheetState.ownerUid === uid && sheetState.mode === 'view') renderSheet();
    };

    function ensureSubscribed(uid) {
        if (!uid || seeded || unsubscribeByUid.has(uid) || !onSnapshot) return;
        const ref = collection(db, 'users', uid, 'recipes');
        const unsubscribe = onSnapshot(
            ref,
            (snapshot) => {
                const next = [];
                snapshot.forEach((docSnap) => next.push({ id: docSnap.id, ...docSnap.data() }));
                recipesByUid.set(uid, next);
                onRecipesChanged(uid);
            },
            (error) => {
                console.error('Error loading recipes:', error);
                recipesByUid.set(uid, []);
                unsubscribeByUid.delete(uid);
                onRecipesChanged(uid);
            }
        );
        unsubscribeByUid.set(uid, unsubscribe);
    }

    // Test mode (?e2eSeed=1) has no Firestore: recipes come from the seed file.
    const applySeedRecipes = (recipes = []) => {
        seeded = true;
        const uid = myUid() || 'e2e-user';
        recipesByUid.set(uid, Array.isArray(recipes) ? recipes.map((recipe) => ({ ...recipe })) : []);
        onRecipesChanged(uid);
    };

    const recipesRef = () => collection(db, 'users', myUid(), 'recipes');

    const saveRecipe = async (id, recipe) => {
        const uid = myUid();
        if (!uid) throw new Error('Please sign in.');
        const nowIso = new Date().toISOString();
        const data = { ...normalizeRecipe(recipe), uid, updatedAt: nowIso };
        if (id) {
            await updateDoc(doc(db, 'users', uid, 'recipes', id), data);
            return id;
        }
        const ref = await addDoc(recipesRef(), { ...data, createdAt: nowIso });
        return ref.id;
    };

    // ---- helpers --------------------------------------------------------------------------------

    const gearName = (id) => (getGasItems?.() || []).find((item) => item.id === id)?.name || '';

    const brewStatsFor = (recipeId) => {
        const brews = (getBrews?.() || []).filter((brew) => brew?.recipeId === recipeId);
        const rated = brews.map((brew) => Number(brew.rating)).filter((r) => Number.isFinite(r) && r > 0);
        const avg = rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : null;
        return { count: brews.length, avg };
    };

    const recipeSummaryLine = (recipe) => {
        const parts = [];
        if (recipe.method) parts.push(esc(recipe.method));
        const dose = fmtNum(recipe.dose);
        const water = fmtNum(recipe.water, 0);
        const ratio = recipeRatio(recipe);
        if (dose && water) parts.push(`${dose} g : ${water} g${ratio ? ` (1:${ratio})` : ''}`);
        else if (dose) parts.push(`${dose} g`);
        if (Number.isFinite(Number(recipe.temp)) && recipe.temp !== null) parts.push(`${fmtNum(recipe.temp)} °C`);
        return parts.join(' · ');
    };

    const timelineHtml = (steps) => {
        const resolved = resolveStepEnds(steps || []);
        if (!resolved.length) return '';
        const total = Math.max(1, resolved.reduce((max, step) => Math.max(max, step.resolvedEndSec), 0));
        const segments = resolved
            .map((step) => {
                const left = (step.startSec / total) * 100;
                const width = Math.max(1.5, ((step.resolvedEndSec - step.startSec) / total) * 100);
                const title = `${stepLabel(step)} ${formatMinSec(step.startSec)}${step.endSec !== null ? `–${formatMinSec(step.endSec)}` : ''}`;
                return `<span class="recipe-timeline-seg recipe-step-${esc(step.type)}" style="left:${left}%;width:${width}%" title="${esc(title)}"></span>`;
            })
            .join('');
        return `<div class="recipe-timeline" aria-hidden="true">${segments}</div><div class="recipe-timeline-scale"><span>0:00</span><span>${formatMinSec(total)}</span></div>`;
    };

    // ---- page ---------------------------------------------------------------------------------

    const isPageVisible = () => {
        const page = document.getElementById('recipesPage');
        return !!page && !page.classList.contains('hidden');
    };

    const bindPage = () => {
        if (boundPage) return;
        const page = document.getElementById('recipesPage');
        if (!page) return;
        boundPage = true;
        const methodSelect = document.getElementById('recipesMethodFilter');
        if (methodSelect && methodSelect.options.length <= 1) {
            RECIPE_METHODS.forEach((method) => methodSelect.add(new Option(method, method)));
        }
        methodSelect?.addEventListener('change', renderPage);
        document.getElementById('recipesSearch')?.addEventListener('input', renderPage);
        // Viewing a friend's recipes uses the same view switch as the other pages.
        document.getElementById('recipesViewSelect')?.addEventListener('change', (event) => {
            changeView?.(event.target.value);
            setTimeout(renderPage, 0);
        });
        document.getElementById('recipesGrid')?.addEventListener('click', (event) => {
            const brewBtn = event.target.closest('[data-recipe-brew]');
            if (brewBtn) {
                event.stopPropagation();
                brewWithRecipe(brewBtn.getAttribute('data-recipe-brew'));
                return;
            }
            const card = event.target.closest('[data-recipe-id]');
            if (card) openRecipeSheet(card.getAttribute('data-recipe-id'), viewUid());
        });
    };

    function renderPage() {
        bindPage();
        const grid = document.getElementById('recipesGrid');
        const empty = document.getElementById('recipesEmpty');
        if (!grid || !empty) return;
        const uid = viewUid();
        ensureSubscribed(uid);
        const method = document.getElementById('recipesMethodFilter')?.value || '';
        const search = (document.getElementById('recipesSearch')?.value || '').trim().toLowerCase();
        const mine = isMineView();
        const rows = recipesFor(uid)
            .filter((recipe) => !method || recipe.method === method)
            .filter((recipe) => !search || `${recipe.name || ''} ${recipe.description || ''}`.toLowerCase().includes(search))
            .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
        empty.classList.toggle('hidden', rows.length > 0);
        empty.querySelector('p').textContent = recipesFor(uid).length ? 'No recipes match.' : 'No recipes saved yet.';
        const cardHtml = (recipe) => {
            const stats = brewStatsFor(recipe.id);
            const statsText = stats.count
                ? `${stats.count} brew${stats.count === 1 ? '' : 's'}${stats.avg !== null ? ` · <i class="fa-solid fa-star"></i> ${fmtNum(stats.avg)}` : ''}`
                : 'No brews yet';
            return `<article class="recipe-card${recipe.archived ? ' is-archived' : ''}" data-recipe-id="${esc(recipe.id)}" tabindex="0">
                <div class="recipe-card-head">
                    <h4 class="recipe-card-name">${esc(recipe.name || 'Untitled recipe')}</h4>
                    ${mine && !recipe.archived ? `<button type="button" class="recipe-brew-btn" data-recipe-brew="${esc(recipe.id)}" title="Brew this"><i class="fa-solid fa-mug-hot"></i><span>Brew this</span></button>` : ''}
                </div>
                <p class="recipe-card-meta">${recipeSummaryLine(recipe) || '&nbsp;'}</p>
                ${timelineHtml(recipe.steps)}
                <p class="recipe-card-stats">${statsText}</p>
            </article>`;
        };
        const active = rows.filter((recipe) => !recipe.archived);
        const archived = rows.filter((recipe) => recipe.archived);
        grid.innerHTML = active.map(cardHtml).join('')
            + (archived.length
                ? `<div class="recipes-group-head"><i class="fa-solid fa-box-archive"></i>Archived</div>${archived.map(cardHtml).join('')}`
                : '');
    }

    const openRecipes = () => {
        document.getElementById('recipesPage')?.classList.remove('hidden');
        renderPage();
    };

    const closeRecipes = () => {
        document.getElementById('recipesPage')?.classList.add('hidden');
    };

    // ---- sheet: view ----------------------------------------------------------------------------

    const bindSheet = () => {
        if (boundSheet) return;
        const overlay = document.getElementById('recipeSheetOverlay');
        if (!overlay) return;
        boundSheet = true;
        overlay.addEventListener('click', (event) => {
            if (event.target === overlay) return void requestCloseSheet();
            const actionEl = event.target.closest('[data-recipe-action]');
            if (!actionEl) return;
            handleSheetAction(actionEl.getAttribute('data-recipe-action'), actionEl);
        });
        overlay.addEventListener('input', handleDraftInput);
        overlay.addEventListener('change', handleDraftChange);
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !overlay.classList.contains('hidden')) requestCloseSheet();
        });
    };

    const currentSheetRecipe = () => (sheetState.recipeId ? findRecipe(sheetState.ownerUid, sheetState.recipeId) : null);

    function openRecipeSheet(recipeId, ownerUid = myUid(), { mode = 'view' } = {}) {
        bindSheet();
        sheetState = { recipeId, ownerUid, mode, draft: null };
        if (mode === 'edit') sheetState.draft = makeDraft(currentSheetRecipe());
        document.getElementById('recipeSheetOverlay')?.classList.remove('hidden');
        renderSheet();
    }

    const createRecipeFromModal = () => {
        if (!myUid()) return showToast?.('Please sign in.');
        bindSheet();
        sheetState = { recipeId: null, ownerUid: myUid(), mode: 'edit', draft: makeDraft(null) };
        document.getElementById('recipeSheetOverlay')?.classList.remove('hidden');
        renderSheet();
    };

    const closeSheet = () => {
        document.getElementById('recipeSheetOverlay')?.classList.add('hidden');
        sheetState = { recipeId: null, ownerUid: null, mode: 'view', draft: null };
    };

    const requestCloseSheet = async () => {
        if (sheetState.mode === 'edit' && sheetState.draft?.dirty) {
            const discard = await openAppConfirm?.({
                title: 'Discard changes?',
                message: 'This will discard unsaved changes to the recipe.',
                confirmLabel: 'Discard',
                cancelLabel: 'Keep editing',
                danger: true
            });
            if (!discard) return;
        }
        closeSheet();
    };

    function renderSheet() {
        const title = document.getElementById('recipeSheetTitle');
        const subtitle = document.getElementById('recipeSheetSubtitle');
        const body = document.getElementById('recipeSheetBody');
        const editBtn = document.getElementById('recipeSheetEditBtn');
        if (!title || !body) return;
        const mine = sheetState.ownerUid === myUid();
        if (sheetState.mode === 'edit') {
            title.textContent = sheetState.recipeId ? 'Edit recipe' : 'Add recipe';
            subtitle.textContent = '';
            editBtn?.classList.add('hidden');
            body.innerHTML = editFormHtml(sheetState.draft);
            return;
        }
        const recipe = currentSheetRecipe();
        if (!recipe) {
            closeSheet();
            return;
        }
        title.textContent = recipe.name || 'Untitled recipe';
        subtitle.innerHTML = recipeSummaryLine(recipe);
        editBtn?.classList.toggle('hidden', !mine);
        body.innerHTML = viewHtml(recipe, mine);
    }

    // The timed steps as a list, with the running water total after each pour.
    const stepsListHtml = (steps) => {
        let running = 0;
        return steps
            .map((step) => {
                const hasWater = stepTypeHasWater(step.type) && step.water;
                if (hasWater) running += Number(step.water);
                const time = `${formatMinSec(step.startSec)}${step.endSec !== null ? `–${formatMinSec(step.endSec)}` : ''}`;
                const temp = step.temp !== null ? `${fmtNum(step.temp)} °C` : '';
                const extra = [hasWater ? `${fmtNum(step.water, 0)} g <span class="recipe-muted">(${fmtNum(running, 0)} g)</span>` : '', temp]
                    .filter(Boolean)
                    .join(' · ');
                return `<li class="recipe-step-view">
                    <span class="recipe-step-dot recipe-step-${esc(step.type)}"></span>
                    <span class="recipe-step-time">${time}</span>
                    <span class="recipe-step-main"><strong>${esc(stepLabel(step))}</strong>${extra ? ` <span class="recipe-step-extra">${extra}</span>` : ''}${step.description ? `<span class="recipe-step-desc">${esc(step.description)}</span>` : ''}</span>
                </li>`;
            })
            .join('');
    };

    const viewHtml = (recipe, mine) => {
        const stats = brewStatsFor(recipe.id);
        const facts = [
            ['Method', esc(recipe.method)],
            ['Dose', recipe.dose !== null && recipe.dose !== undefined ? `${fmtNum(recipe.dose)} g` : ''],
            ['Water', recipe.water !== null && recipe.water !== undefined ? `${fmtNum(recipe.water, 0)} g` : ''],
            ['Ratio', recipeRatio(recipe) ? `1:${recipeRatio(recipe)}` : ''],
            ['Grind', esc(recipe.grind)],
            ['Temp', recipe.temp !== null && recipe.temp !== undefined ? `${fmtNum(recipe.temp)} °C` : '']
        ].filter(([, value]) => value);
        const gear = mine ? (recipe.gearIds || []).map(gearName).filter(Boolean) : [];
        const steps = normalizeRecipeSteps(recipe.steps);
        const stepsHtml = stepsListHtml(steps);
        const actions = mine
            ? `${recipe.archived ? '' : `<button type="button" class="recipe-primary-btn" data-recipe-action="brew"><i class="fa-solid fa-mug-hot"></i> Brew this</button>`}
               <button type="button" class="recipe-secondary-btn" data-recipe-action="archive"><i class="fa-solid fa-box-archive"></i> ${recipe.archived ? 'Unarchive' : 'Archive'}</button>
               <button type="button" class="recipe-danger-btn" data-recipe-action="delete"><i class="fa-solid fa-trash"></i> Delete</button>`
            : `<button type="button" class="recipe-primary-btn" data-recipe-action="copy"><i class="fa-solid fa-copy"></i> Copy to my recipes</button>`;
        return `
            ${recipe.description ? `<p class="recipe-description">${esc(recipe.description)}</p>` : ''}
            ${isSafeLink(recipe.link) ? `<p class="recipe-link"><a href="${esc(recipe.link)}" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-arrow-up-right-from-square"></i> ${esc(recipe.link)}</a></p>` : ''}
            ${facts.length ? `<dl class="recipe-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}
            ${gear.length ? `<p class="recipe-gear"><span class="recipe-label">Gear</span> ${gear.map((name) => `<span class="recipe-pill">${esc(name)}</span>`).join(' ')}</p>` : ''}
            ${steps.length ? `${timelineHtml(steps)}<ol class="recipe-steps-view">${stepsHtml}</ol>` : '<p class="recipe-muted">No steps yet.</p>'}
            ${mine ? `<p class="recipe-muted recipe-stats-line">${stats.count ? `${stats.count} brew${stats.count === 1 ? '' : 's'}${stats.avg !== null ? `, average ${fmtNum(stats.avg)} ★` : ''}` : 'No brews with this recipe yet.'}</p>` : ''}
            <div class="recipe-actions">${actions}</div>`;
    };

    // ---- sheet: edit ----------------------------------------------------------------------------

    const makeDraft = (recipe) => {
        const clean = normalizeRecipe(recipe || {});
        return {
            ...clean,
            dose: clean.dose ?? '',
            water: clean.water ?? '',
            temp: clean.temp ?? '',
            steps: clean.steps.map((step) => ({ ...step, key: Math.random().toString(36).slice(2) })),
            dirty: false
        };
    };

    const methodOptions = (selected) => {
        const list = RECIPE_METHODS.includes(selected) || !selected ? RECIPE_METHODS : [selected, ...RECIPE_METHODS];
        return `<option value="">Select method</option>${list
            .map((method) => `<option value="${esc(method)}"${method === selected ? ' selected' : ''}>${esc(method)}</option>`)
            .join('')}`;
    };

    const gearPickerHtml = (draft) => {
        const items = (getGasItems?.() || [])
            .filter((item) => !item.archived || draft.gearIds.includes(item.id))
            .filter((item) => !draft.method || draft.gearIds.includes(item.id) || !(item.methods || []).length || item.methods.includes(draft.method))
            .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
        if (!items.length) return '<p class="recipe-muted">No gear for this method.</p>';
        return `<div class="recipe-gear-picker">${items
            .map(
                (item) => `<label class="recipe-gear-option"><input type="checkbox" data-draft-gear="${esc(item.id)}"${draft.gearIds.includes(item.id) ? ' checked' : ''}> ${esc(item.name || 'Unnamed gear')}</label>`
            )
            .join('')}</div>`;
    };

    const stepRowHtml = (step, index, draft, running) => {
        const water = stepTypeHasWater(step.type);
        const recipeTemp = draft.temp === '' ? '' : fmtNum(draft.temp);
        return `<li class="recipe-step-row" data-step-index="${index}">
            <div class="recipe-step-row-top">
                <select data-step-field="type" aria-label="Step type" class="recipe-input recipe-step-type recipe-step-border-${esc(step.type)}">
                    ${STEP_TYPES.map((type) => `<option value="${type.key}"${type.key === step.type ? ' selected' : ''}>${type.label}</option>`).join('')}
                </select>
                ${step.type === 'custom' ? `<input type="text" data-step-field="name" value="${esc(step.name || '')}" placeholder="Step name, e.g. Close valve" aria-label="Step name" class="recipe-input recipe-step-name">` : ''}
                <button type="button" class="recipe-icon-btn" data-recipe-action="remove-step" data-step-index="${index}" title="Remove step" aria-label="Remove step"><i class="fa-solid fa-trash"></i></button>
            </div>
            <div class="recipe-step-row-fields">
                <label>Start<input type="text" inputmode="numeric" data-step-field="startSec" value="${formatMinSec(step.startSec)}" placeholder="m:ss" class="recipe-input"></label>
                <label>End<input type="text" inputmode="numeric" data-step-field="endSec" value="${step.endSec === null ? '' : formatMinSec(step.endSec)}" placeholder="m:ss" class="recipe-input"></label>
                ${water ? `<label>Water (g)<input type="number" step="any" min="0" data-step-field="water" value="${step.water ?? ''}" class="recipe-input"><span class="recipe-running">Total ${fmtNum(running, 0)} g</span></label>` : ''}
                <label>Temp (°C)<input type="number" step="any" data-step-field="temp" value="${step.temp ?? ''}" placeholder="${esc(recipeTemp)}" class="recipe-input"></label>
            </div>
            <input type="text" data-step-field="description" value="${esc(step.description || '')}" placeholder="Description" aria-label="Step description" class="recipe-input recipe-step-description">
        </li>`;
    };

    const stepsEditorHtml = (draft) => {
        let running = 0;
        const rows = draft.steps
            .map((step, index) => {
                if (stepTypeHasWater(step.type)) running += Number(step.water) || 0;
                return stepRowHtml(step, index, draft, running);
            })
            .join('');
        const total = stepWaterTotal(draft.steps);
        const waterTarget = Number(draft.water);
        const mismatch = total > 0 && Number.isFinite(waterTarget) && waterTarget > 0 && Math.round(total) !== Math.round(waterTarget);
        return `<ol class="recipe-steps-edit" id="recipeStepsEditor">${rows}</ol>
            ${mismatch ? `<p class="recipe-warning">Steps add up to ${fmtNum(total, 0)} g; the recipe says ${fmtNum(waterTarget, 0)} g.</p>` : ''}
            <button type="button" class="recipe-secondary-btn" data-recipe-action="add-step"><i class="fa-solid fa-plus"></i> Add step</button>`;
    };

    const editFormHtml = (draft) => {
        const ratio = recipeRatio(draft);
        return `<form id="recipeEditForm" class="recipe-form" autocomplete="off">
            <label class="recipe-field recipe-field-wide">Name<input type="text" data-draft="name" value="${esc(draft.name)}" placeholder="e.g. Switch Hybrid – Tetsu Kasuya" class="recipe-input" required></label>
            <label class="recipe-field recipe-field-wide">Description<textarea data-draft="description" rows="2" class="recipe-input">${esc(draft.description)}</textarea></label>
            <label class="recipe-field recipe-field-wide">Link<input type="url" data-draft="link" value="${esc(draft.link)}" placeholder="https://" class="recipe-input"></label>
            <label class="recipe-field">Method<select data-draft="method" class="recipe-input">${methodOptions(draft.method)}</select></label>
            <label class="recipe-field">Grind<input type="text" data-draft="grind" value="${esc(draft.grind)}" placeholder="e.g. 24 clicks" class="recipe-input"></label>
            <label class="recipe-field">Dose (g)<input type="number" step="any" min="0" data-draft="dose" value="${draft.dose}" class="recipe-input"></label>
            <label class="recipe-field">Water (g)<input type="number" step="any" min="0" data-draft="water" value="${draft.water}" class="recipe-input"><span class="recipe-running" id="recipeDraftRatio">${ratio ? `Ratio 1:${ratio}` : ''}</span></label>
            <label class="recipe-field">Temp (°C)<input type="number" step="any" data-draft="temp" value="${draft.temp}" class="recipe-input"></label>
            <div class="recipe-field recipe-field-wide"><span class="recipe-label">Gear</span><div id="recipeDraftGear">${gearPickerHtml(draft)}</div></div>
            <div class="recipe-field recipe-field-wide"><span class="recipe-label">Steps</span><div id="recipeDraftSteps">${stepsEditorHtml(draft)}</div></div>
            <div class="recipe-actions recipe-field-wide">
                <button type="button" class="recipe-secondary-btn" data-recipe-action="cancel-edit">Cancel</button>
                <button type="button" class="recipe-primary-btn" data-recipe-action="save"><i class="fa-solid fa-check"></i> Save recipe</button>
            </div>
        </form>`;
    };

    const rerenderSteps = () => {
        const host = document.getElementById('recipeDraftSteps');
        if (host && sheetState.draft) host.innerHTML = stepsEditorHtml(sheetState.draft);
    };

    const sortDraftSteps = () => {
        const draft = sheetState.draft;
        draft.steps = draft.steps
            .map((step, index) => ({ step, index }))
            .sort((a, b) => a.step.startSec - b.step.startSec || a.index - b.index)
            .map(({ step }) => step);
    };

    function handleDraftInput(event) {
        const draft = sheetState.draft;
        if (!draft || sheetState.mode !== 'edit') return;
        const el = event.target;
        const field = el.getAttribute('data-draft');
        if (field) {
            draft[field] = el.value;
            draft.dirty = true;
            if (field === 'dose' || field === 'water') {
                const ratio = recipeRatio(draft);
                const ratioEl = document.getElementById('recipeDraftRatio');
                if (ratioEl) ratioEl.textContent = ratio ? `Ratio 1:${ratio}` : '';
            }
            return;
        }
        const stepField = el.getAttribute('data-step-field');
        const row = el.closest('[data-step-index]');
        if (!stepField || !row) return;
        const step = draft.steps[Number(row.getAttribute('data-step-index'))];
        if (!step) return;
        draft.dirty = true;
        if (stepField === 'name' || stepField === 'description') step[stepField] = el.value;
        if (stepField === 'water' || stepField === 'temp') step[stepField] = el.value === '' ? null : Number(el.value);
    }

    function handleDraftChange(event) {
        const draft = sheetState.draft;
        if (!draft || sheetState.mode !== 'edit') return;
        const el = event.target;
        const gearId = el.getAttribute('data-draft-gear');
        if (gearId) {
            draft.dirty = true;
            draft.gearIds = el.checked ? [...new Set([...draft.gearIds, gearId])] : draft.gearIds.filter((id) => id !== gearId);
            return;
        }
        const field = el.getAttribute('data-draft');
        if (field === 'method') {
            draft.method = el.value;
            const gearHost = document.getElementById('recipeDraftGear');
            if (gearHost) gearHost.innerHTML = gearPickerHtml(draft);
            return;
        }
        if (field === 'temp' || field === 'water') {
            rerenderSteps();
            return;
        }
        const stepField = el.getAttribute('data-step-field');
        const row = el.closest('[data-step-index]');
        if (!stepField || !row) return;
        const step = draft.steps[Number(row.getAttribute('data-step-index'))];
        if (!step) return;
        draft.dirty = true;
        if (stepField === 'type') {
            step.type = el.value;
            if (!stepTypeHasWater(step.type)) step.water = null;
            rerenderSteps();
            return;
        }
        if (stepField === 'startSec' || stepField === 'endSec') {
            const seconds = parseMinSec(el.value);
            if (stepField === 'startSec') step.startSec = seconds ?? 0;
            else step.endSec = seconds;
            if (step.endSec !== null && step.endSec < step.startSec) step.endSec = step.startSec;
            sortDraftSteps();
            rerenderSteps();
            return;
        }
        if (stepField === 'water') rerenderSteps();
    }

    const addDraftStep = () => {
        const draft = sheetState.draft;
        const last = draft.steps[draft.steps.length - 1];
        const startSec = last ? (last.endSec ?? last.startSec + 30) : 0;
        draft.steps.push({ type: last ? 'pour' : 'bloom', startSec, endSec: null, water: null, temp: null, description: '', key: Math.random().toString(36).slice(2) });
        draft.dirty = true;
        rerenderSteps();
        const rows = document.querySelectorAll('#recipeStepsEditor li[data-step-index]');
        rows[rows.length - 1]?.querySelector('[data-step-field="startSec"]')?.focus();
    };

    const saveDraft = async () => {
        const draft = sheetState.draft;
        if (!draft) return;
        if (!String(draft.name || '').trim()) {
            showToast?.('Give the recipe a name.');
            document.querySelector('#recipeEditForm [data-draft="name"]')?.focus();
            return;
        }
        try {
            const id = await saveRecipe(sheetState.recipeId, draft);
            sheetState = { recipeId: id, ownerUid: myUid(), mode: 'view', draft: null };
            showToast?.('Recipe saved.');
            if (!findRecipe(myUid(), id)) {
                // The live listener has not delivered it yet (or test mode without Firestore).
                recipesByUid.set(myUid(), [...recipesFor(myUid()), { id, uid: myUid(), ...normalizeRecipe(draft) }]);
                onRecipesChanged(myUid());
            }
            renderSheet();
        } catch (error) {
            console.error('Failed saving recipe:', error);
            showToast?.('Could not save the recipe.');
        }
    };

    // ---- sheet actions --------------------------------------------------------------------------

    async function handleSheetAction(action, el) {
        const recipe = currentSheetRecipe();
        if (action === 'close') return void requestCloseSheet();
        if (action === 'edit' && recipe) {
            sheetState = { ...sheetState, mode: 'edit', draft: makeDraft(recipe) };
            return renderSheet();
        }
        if (action === 'cancel-edit') {
            if (!sheetState.recipeId) return void requestCloseSheet();
            if (sheetState.draft?.dirty) {
                const discard = await openAppConfirm?.({ title: 'Discard changes?', message: 'This will discard unsaved changes to the recipe.', confirmLabel: 'Discard', cancelLabel: 'Keep editing', danger: true });
                if (!discard) return;
            }
            sheetState = { ...sheetState, mode: 'view', draft: null };
            return renderSheet();
        }
        if (action === 'add-step') return addDraftStep();
        if (action === 'remove-step') {
            sheetState.draft.steps.splice(Number(el.getAttribute('data-step-index')), 1);
            sheetState.draft.dirty = true;
            return rerenderSteps();
        }
        if (action === 'save') return saveDraft();
        if (action === 'brew' && recipe) {
            closeSheet();
            return brewWithRecipe(recipe.id);
        }
        if (action === 'archive' && recipe) {
            try {
                await updateDoc(doc(db, 'users', myUid(), 'recipes', recipe.id), { archived: !recipe.archived, updatedAt: new Date().toISOString() });
                showToast?.(recipe.archived ? 'Recipe unarchived.' : 'Recipe archived.');
            } catch (error) {
                console.error('Failed archiving recipe:', error);
                showToast?.('Could not change the recipe.');
            }
            return;
        }
        if (action === 'delete' && recipe) {
            const ok = await openAppConfirm?.({
                title: 'Delete recipe?',
                message: `"${recipe.name || 'Untitled recipe'}" will be deleted. Brews that followed it keep their own copy.`,
                confirmLabel: 'Delete',
                cancelLabel: 'Cancel',
                danger: true
            });
            if (!ok) return;
            try {
                await deleteDoc(doc(db, 'users', myUid(), 'recipes', recipe.id));
                closeSheet();
                showToast?.('Recipe deleted.');
            } catch (error) {
                console.error('Failed deleting recipe:', error);
                showToast?.('Could not delete the recipe.');
            }
            return;
        }
        if (action === 'copy' && recipe) return copyRecipeToMine({ ownerUid: sheetState.ownerUid, recipeId: recipe.id, fallback: recipe });
    }

    // ---- brew card: the recipe the brew followed ------------------------------------------------

    // The brew card shows the copy the brew kept (what it aimed for), not the live recipe. The name
    // opens the recipe sheet while the recipe still exists in the owner's library.
    const brewCardRecipeHtml = (brew) => {
        const copy = brew?.recipe;
        if (!copy?.name) return '';
        const ownerUid = copy.ownerUid || brew.uid || myUid();
        const recipeId = brew.recipeId || copy.id || '';
        if (ownerUid) ensureSubscribed(ownerUid);
        const steps = normalizeRecipeSteps(copy.steps);
        const summary = recipeSummaryLine(copy);
        const name = recipeId
            ? `<button type="button" class="brew-card-recipe-name" data-brew-card-recipe="${esc(recipeId)}" data-brew-card-recipe-owner="${esc(ownerUid)}">${esc(copy.name)} <i class="fa-solid fa-chevron-right"></i></button>`
            : `<span class="brew-card-recipe-name">${esc(copy.name)}</span>`;
        return `
            <div class="flex justify-between items-center mb-2">
                <span class="text-xs font-bold text-coffee-500 dark:text-[#78716c] uppercase"><i class="fa-solid fa-list-ol mr-1"></i> Recipe</span>
            </div>
            <div class="brew-card-recipe">
                <div>${name}${summary ? `<p class="recipe-muted">${summary}</p>` : ''}${copy.grind ? `<p class="recipe-muted">Grind ${esc(copy.grind)}</p>` : ''}</div>
                ${steps.length ? `<div>${timelineHtml(steps)}</div><ol class="recipe-steps-view">${stepsListHtml(steps)}</ol>` : ''}
            </div>`;
    };

    const openRecipeFromBrewCard = (recipeId, ownerUid) => {
        if (!recipeId) return;
        const uid = ownerUid || myUid();
        if (!findRecipe(uid, recipeId)) return void showToast?.('This recipe is no longer in the library. The brew keeps its own copy.');
        openRecipeSheet(recipeId, uid);
    };

    // ---- copying a friend's recipe ------------------------------------------------------------

    // A friend's copy reads the owner's current recipe; when that is gone it falls back to the
    // copy the shared brew or Moment carries. Gear links are dropped: they belong to the owner.
    const copyRecipeToMine = async ({ ownerUid, recipeId, fallback = null } = {}) => {
        if (!myUid()) return showToast?.('Please sign in.');
        let source = null;
        if (ownerUid && recipeId && getDoc) {
            try {
                const snap = await getDoc(doc(db, 'users', ownerUid, 'recipes', recipeId));
                if (snap.exists()) source = snap.data();
            } catch (error) {
                console.warn('Could not read the recipe, using the copy on the brew:', error);
            }
        }
        source = source || fallback;
        if (!source) return showToast?.('This recipe is no longer available.');
        try {
            await saveRecipe(null, { ...source, gearIds: [], archived: false });
            showToast?.(`"${source.name || 'Recipe'}" added to your recipes.`);
        } catch (error) {
            console.error('Failed copying recipe:', error);
            showToast?.('Could not copy the recipe.');
        }
    };

    // ---- brew form: Recipe field ----------------------------------------------------------------

    const getBrewRecipeSelect = () => document.getElementById('brewRecipeSelect');

    function refreshBrewRecipeOptions() {
        const select = getBrewRecipeSelect();
        if (!select) return;
        bindBrewRecipeField();
        const current = select.value || brewFormCopy?.id || '';
        const recipes = recipesFor(myUid())
            .filter((recipe) => !recipe.archived || recipe.id === current)
            .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
        const options = ['<option value="">No recipe</option>'];
        recipes.forEach((recipe) => options.push(`<option value="${esc(recipe.id)}">${esc(recipe.name || 'Untitled recipe')}</option>`));
        if (current && !recipes.some((recipe) => recipe.id === current) && brewFormCopy?.id === current) {
            options.push(`<option value="${esc(current)}">${esc(brewFormCopy.name || 'Recipe')} (deleted)</option>`);
        }
        select.innerHTML = options.join('');
        select.value = current;
        const wrap = document.getElementById('brewRecipeFieldWrap');
        if (wrap) wrap.classList.toggle('hidden', options.length <= 1);
    }

    function bindBrewRecipeField() {
        if (boundBrewField) return;
        const select = getBrewRecipeSelect();
        if (!select) return;
        boundBrewField = true;
        select.addEventListener('change', () => pickBrewRecipe(select.value));
    }

    const setGraphTarget = (copy) => {
        const scale = getCoffeeScale?.();
        if (scale?.setTargetRecipe) scale.setTargetRecipe(copy || null);
    };

    const readBrewFormValues = () => {
        const values = {};
        BREW_FORM_FIELDS.forEach((id) => {
            values[id] = document.getElementById(id)?.value ?? '';
        });
        values.gearIds = getSelectedBrewGearIds?.() || [];
        return values;
    };

    const setFieldValue = (id, value, eventName = null) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.value = value ?? '';
        if (eventName) el.dispatchEvent(new Event(eventName, { bubbles: true }));
    };

    const writeBrewFormValues = (values) => {
        setFieldValue('method', values.method, 'change');
        setFieldValue('methodOther', values.methodOther);
        setFieldValue('inputWeight', values.inputWeight, 'input');
        setFieldValue('inputYield', values.inputYield, 'input');
        setFieldValue('grind', values.grind);
        setFieldValue('tempNumeric', values.tempNumeric);
        setSelectedBrewGearIds?.(values.gearIds || []);
    };

    const applyRecipeToBrewForm = (recipe) => {
        const methodSelect = document.getElementById('method');
        const methodKnown = !!recipe.method && Array.from(methodSelect?.options || []).some((opt) => opt.value === recipe.method);
        const current = readBrewFormValues();
        const activeGear = new Set((getGasItems?.() || []).filter((item) => !item.archived).map((item) => item.id));
        const grindNumber = parseFloat(String(recipe.grind || '').replace(',', '.'));
        writeBrewFormValues({
            method: recipe.method ? (methodKnown ? recipe.method : 'Other') : current.method,
            methodOther: recipe.method && !methodKnown ? recipe.method : current.methodOther,
            inputWeight: recipe.dose ?? current.inputWeight,
            inputYield: recipe.water ?? current.inputYield,
            grind: Number.isFinite(grindNumber) ? grindNumber : current.grind,
            tempNumeric: recipe.temp ?? current.tempNumeric,
            gearIds: (recipe.gearIds || []).length ? recipe.gearIds.filter((id) => activeGear.has(id)) : current.gearIds
        });
    };

    const hideUndoToast = () => {
        if (undoTimer) clearTimeout(undoTimer);
        undoTimer = null;
        document.getElementById('recipeUndoToast')?.remove();
    };

    const showUndoToast = (recipeName, onUndo) => {
        hideUndoToast();
        const toast = document.createElement('div');
        toast.id = 'recipeUndoToast';
        toast.className = 'recipe-undo-toast';
        toast.setAttribute('role', 'status');
        toast.innerHTML = `<span>Filled in from <strong>${esc(recipeName || 'recipe')}</strong></span><button type="button">Undo</button>`;
        toast.querySelector('button').addEventListener('click', () => {
            hideUndoToast();
            onUndo();
        });
        document.body.appendChild(toast);
        undoTimer = setTimeout(hideUndoToast, 8000);
    };

    // Picking a recipe overwrites method, gear, dose, water, grind and temp; Undo puts the
    // previous values and the previous recipe back. "No recipe" only removes the link.
    function pickBrewRecipe(recipeId, { withUndo = true } = {}) {
        const select = getBrewRecipeSelect();
        const previousId = select?.dataset.lastValue || '';
        if (select) {
            select.value = recipeId || '';
            select.dataset.lastValue = recipeId || '';
        }
        if (!recipeId) {
            brewFormCopy = null;
            setGraphTarget(null);
            return;
        }
        const recipe = findRecipe(myUid(), recipeId);
        if (!recipe) return;
        const before = readBrewFormValues();
        const previousCopy = brewFormCopy;
        applyRecipeToBrewForm(recipe);
        brewFormCopy = buildBrewRecipeCopy(recipe, myUid());
        setGraphTarget(brewFormCopy);
        if (!withUndo) return;
        showUndoToast(recipe.name, () => {
            writeBrewFormValues(before);
            brewFormCopy = previousCopy;
            if (select) {
                select.value = previousId;
                select.dataset.lastValue = previousId;
            }
            setGraphTarget(previousCopy);
        });
    }

    // Called when the brew form shows a brew (edit, repeat, duplicate).
    const setBrewFormFromBrew = (brew) => {
        hideUndoToast();
        brewFormCopy = brew?.recipe && typeof brew.recipe === 'object' ? { ...brew.recipe, id: brew.recipe.id || brew.recipeId || '' } : null;
        ensureSubscribed(myUid());
        const select = getBrewRecipeSelect();
        refreshBrewRecipeOptions();
        if (select) {
            select.value = brew?.recipeId || '';
            select.dataset.lastValue = select.value;
        }
        setGraphTarget(brewFormCopy);
    };

    const clearBrewForm = () => {
        hideUndoToast();
        brewFormCopy = null;
        ensureSubscribed(myUid());
        refreshBrewRecipeOptions();
        const select = getBrewRecipeSelect();
        if (select) {
            select.value = '';
            select.dataset.lastValue = '';
        }
        setGraphTarget(null);
        // "Brew this" opens Add brew, which resets the form; the recipe is picked after that.
        if (pendingBrewRecipeId) {
            const recipeId = pendingBrewRecipeId;
            pendingBrewRecipeId = null;
            requestAnimationFrame(() => {
                refreshBrewRecipeOptions();
                pickBrewRecipe(recipeId, { withUndo: false });
            });
        }
    };

    // What the brew stores: the link and a copy of the recipe as it is now. A brew whose
    // recipe was deleted keeps the copy it already had.
    const getBrewRecipeLink = () => {
        const recipeId = getBrewRecipeSelect()?.value || '';
        if (!recipeId) return { recipeId: null, recipe: null };
        const recipe = findRecipe(myUid(), recipeId);
        if (recipe) return { recipeId, recipe: buildBrewRecipeCopy(recipe, myUid()) };
        if (brewFormCopy?.id === recipeId) return { recipeId, recipe: brewFormCopy };
        return { recipeId: null, recipe: null };
    };

    function brewWithRecipe(recipeId) {
        if (!findRecipe(myUid(), recipeId)) return;
        closeRecipes();
        pendingBrewRecipeId = recipeId;
        openAddBrew?.();
    }

    return {
        openRecipes,
        closeRecipes,
        renderRecipesPage: renderPage,
        createRecipeFromModal,
        openRecipeSheet,
        brewCardRecipeHtml,
        openRecipeFromBrewCard,
        getOpenRecipeId: () => (sheetState.recipeId && sheetState.mode === 'view' ? sheetState.recipeId : null),
        closeRecipeSheet: () => closeSheet(),
        copyRecipeToMine,
        applySeedRecipes,
        getMyRecipes,
        brewRecipeField: {
            setFromBrew: setBrewFormFromBrew,
            clear: clearBrewForm,
            getLink: getBrewRecipeLink,
            refresh: refreshBrewRecipeOptions
        }
    };
};
