// Recipe data model: step types, time formatting, normalising a recipe for storage, the copy a brew
// keeps of its recipe, and the target series the brew graph draws from a recipe.

export const STEP_TYPES = [
    { key: 'bloom', label: 'Bloom', water: true },
    { key: 'pour', label: 'Pour', water: true },
    { key: 'swirl', label: 'Swirl', water: false },
    { key: 'drain', label: 'Drain', water: false },
    { key: 'drawdown', label: 'Drawdown', water: false },
    { key: 'steep', label: 'Steep', water: false },
    { key: 'custom', label: 'Custom', water: false }
];

const STEP_TYPE_MAP = new Map(STEP_TYPES.map((type) => [type.key, type]));

// Same method list as the brew form's Brewing method field.
export const RECIPE_METHODS = [
    'Espresso',
    'V60',
    'Hario Switch',
    'Clever Dripper',
    'Aeropress',
    'OXO Rapid Brewer',
    'French Press',
    'Chemex',
    'Other'
];

export const stepTypeHasWater = (type) => !!STEP_TYPE_MAP.get(type)?.water;

export const stepLabel = (step) => {
    if (step?.type === 'custom') return (step.name || '').trim() || 'Custom';
    return STEP_TYPE_MAP.get(step?.type)?.label || 'Step';
};

const toNumberOrNull = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
};

const toText = (value) => (typeof value === 'string' ? value.trim() : '');

// "1:30", "90", "1.30" or "1m30" → 90 seconds. Empty or unreadable → null.
export const parseMinSec = (value) => {
    const text = String(value ?? '').trim();
    if (!text) return null;
    const match = text.match(/^(\d+)\s*[:.m'’]\s*(\d{1,2})\s*s?$/i);
    if (match) return Number(match[1]) * 60 + Number(match[2]);
    if (/^\d+$/.test(text)) return Number(text);
    return null;
};

export const formatMinSec = (seconds) => {
    const n = toNumberOrNull(seconds);
    if (n === null || n < 0) return '';
    const whole = Math.round(n);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

export const normalizeStep = (step = {}) => {
    const type = STEP_TYPE_MAP.has(step.type) ? step.type : 'custom';
    const startSec = Math.max(0, Math.round(toNumberOrNull(step.startSec) ?? 0));
    const endRaw = toNumberOrNull(step.endSec);
    const endSec = endRaw === null ? null : Math.max(startSec, Math.round(endRaw));
    const water = stepTypeHasWater(type) ? toNumberOrNull(step.water) : null;
    const temp = toNumberOrNull(step.temp);
    const out = { type, startSec, endSec, water, temp, description: toText(step.description) };
    if (type === 'custom') out.name = toText(step.name);
    return out;
};

export const sortSteps = (steps = []) =>
    steps
        .map((step, index) => ({ step, index }))
        .sort((a, b) => a.step.startSec - b.step.startSec || a.index - b.index)
        .map(({ step }) => step);

export const normalizeRecipeSteps = (steps) => sortSteps((Array.isArray(steps) ? steps : []).map(normalizeStep));

// The fields a recipe stores (besides uid and timestamps).
export const normalizeRecipe = (recipe = {}) => ({
    name: toText(recipe.name),
    description: toText(recipe.description),
    link: toText(recipe.link),
    method: toText(recipe.method),
    dose: toNumberOrNull(recipe.dose),
    water: toNumberOrNull(recipe.water),
    grind: toText(recipe.grind),
    temp: toNumberOrNull(recipe.temp),
    gearIds: Array.isArray(recipe.gearIds) ? [...new Set(recipe.gearIds.filter((id) => typeof id === 'string' && id))] : [],
    steps: normalizeRecipeSteps(recipe.steps),
    archived: !!recipe.archived
});

export const recipeRatio = (recipe) => {
    const dose = toNumberOrNull(recipe?.dose);
    const water = toNumberOrNull(recipe?.water);
    if (!dose || !water) return null;
    return Math.round((water / dose) * 10) / 10;
};

export const stepWaterTotal = (steps = []) =>
    (Array.isArray(steps) ? steps : []).reduce((sum, step) => sum + (stepTypeHasWater(step?.type) ? toNumberOrNull(step.water) || 0 : 0), 0);

// The copy a brew keeps of the recipe it followed, so later edits to the recipe do not change
// what the brew aimed for. The owner uid lets a friend copy the live recipe from a shared brew.
export const buildBrewRecipeCopy = (recipe, ownerUid = '') => {
    if (!recipe) return null;
    const clean = normalizeRecipe(recipe);
    return {
        id: recipe.id || '',
        ownerUid: ownerUid || recipe.uid || '',
        name: clean.name,
        link: clean.link,
        method: clean.method,
        dose: clean.dose,
        water: clean.water,
        grind: clean.grind,
        temp: clean.temp,
        steps: clean.steps
    };
};

// When a step has no end time it lasts until the next step starts; a last step without an end
// gets a short default so it still shows on the graph.
const LAST_STEP_DEFAULT_SEC = 10;
const POUR_RATE_G_PER_SEC = 5;

export const resolveStepEnds = (steps = []) => {
    const sorted = normalizeRecipeSteps(steps);
    return sorted.map((step, index) => {
        if (step.endSec !== null) return { ...step, resolvedEndSec: step.endSec };
        const next = sorted.slice(index + 1).find((other) => other.startSec > step.startSec);
        const resolvedEndSec = next ? next.startSec : step.startSec + LAST_STEP_DEFAULT_SEC;
        return { ...step, resolvedEndSec };
    });
};

// Target weight over time: starts at 0, rises during each bloom and pour to the running total
// and stays flat in between. Points are { tMs, w }.
export const buildTargetWeightPoints = (steps = []) => {
    const resolved = resolveStepEnds(steps);
    const points = [{ tMs: 0, w: 0 }];
    let total = 0;
    resolved.forEach((step) => {
        if (!stepTypeHasWater(step.type)) return;
        const water = toNumberOrNull(step.water);
        if (!water) return;
        // A pour without an end time is assumed to go at about 5 g/s, up to the next step.
        const endSec = step.endSec !== null
            ? step.endSec
            : Math.min(step.resolvedEndSec, step.startSec + Math.max(3, Math.round(water / POUR_RATE_G_PER_SEC)));
        points.push({ tMs: step.startSec * 1000, w: total });
        total += water;
        points.push({ tMs: endSec * 1000, w: total });
    });
    const lastEnd = resolved.reduce((max, step) => Math.max(max, step.resolvedEndSec), 0);
    if (lastEnd * 1000 > points[points.length - 1].tMs) points.push({ tMs: lastEnd * 1000, w: total });
    return points.length > 1 ? points : [];
};

export const recipeTargetFromCopy = (copy) => {
    const steps = Array.isArray(copy?.steps) ? copy.steps : [];
    if (!steps.length) return null;
    return { name: copy.name || '', steps: resolveStepEnds(steps), weightPoints: buildTargetWeightPoints(steps) };
};
