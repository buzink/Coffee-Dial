// Brew coach: a fixed banner in the brew form that follows the linked recipe's steps on the
// scale timer. It shows the running time large and, a few seconds before each step, what to do
// next (start a pour, open the valve, swirl).
import { formatMinSec, stepLabel, stepTypeHasWater } from '../../core/recipe-model.js';

// Seconds before a step starts that the coach announces it.
export const COACH_LEAD_SEC = 5;

const VALVE_METHODS = /switch|clever/i;

const formatTarget = (grams) => `${Math.round(grams)} g`;

// What to do for a step, as a short instruction. Water steps name the scale weight to pour to.
export const coachAction = (step, method = '') => {
    const water = step.targetWeight;
    switch (step.type) {
        case 'bloom':
            return water ? `Bloom to ${formatTarget(water)}` : 'Bloom';
        case 'pour':
            return water ? `Pour to ${formatTarget(water)}` : 'Pour';
        case 'swirl':
            return 'Swirl';
        case 'drain':
            return VALVE_METHODS.test(method) ? 'Open the valve' : 'Drain';
        case 'drawdown':
            return 'Let it draw down';
        case 'steep':
            return VALVE_METHODS.test(method) ? 'Close the valve and steep' : 'Steep';
        default:
            return stepLabel(step);
    }
};

// The recipe's steps with the scale weight each water step pours to, and when each step ends:
// its own end, else the start of the next step, else never (the last step stays current).
export const buildCoachSteps = (steps = []) => {
    let total = 0;
    const list = (Array.isArray(steps) ? steps : [])
        .filter((step) => Number.isFinite(step?.startSec))
        .slice()
        .sort((a, b) => a.startSec - b.startSec)
        .map((step) => {
            if (stepTypeHasWater(step.type) && Number.isFinite(step.water)) total += step.water;
            return { ...step, targetWeight: stepTypeHasWater(step.type) && Number.isFinite(step.water) ? total : null };
        });
    return list.map((step, index) => {
        const next = list[index + 1];
        const endSec = Number.isFinite(step.endSec) && step.endSec > step.startSec
            ? step.endSec
            : next ? next.startSec : null;
        return { ...step, endSec };
    });
};

// Where the brew is at `t` seconds: the current step, the next one and the coach's phase.
//   idle  – timer not started yet
//   soon  – the next step starts within COACH_LEAD_SEC
//   now   – a step is under way
//   wait  – between steps, nothing to do yet
//   done  – every step has ended
export const coachStateAt = (coachSteps, t, { started = true } = {}) => {
    if (!coachSteps.length) return { phase: 'done', current: null, next: null, secondsToNext: null };
    const current = coachSteps.find((step) => step.startSec <= t && (step.endSec === null || t < step.endSec)) || null;
    const next = coachSteps.find((step) => step.startSec > t) || null;
    const secondsToNext = next ? next.startSec - t : null;
    if (!started) return { phase: 'idle', current: null, next: coachSteps[0], secondsToNext: coachSteps[0].startSec };
    if (next && secondsToNext <= COACH_LEAD_SEC) return { phase: 'soon', current, next, secondsToNext };
    if (current) return { phase: 'now', current, next, secondsToNext };
    if (next) return { phase: 'wait', current: null, next, secondsToNext };
    return { phase: 'done', current: null, next: null, secondsToNext: null };
};

// Steps that start at the same second are announced together ("Close valve + Pour to 280 g").
export const groupActionAt = (coachSteps, startSec, method = '') =>
    coachSteps.filter((step) => step.startSec === startSec).map((step) => coachAction(step, method)).join(' + ');

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const formatClock = (ms) => formatMinSec(Math.max(0, Math.floor(ms / 1000))) || '0:00';

export function createBrewCoach({ getElapsedMs, isRunning, getRecipe }) {
    let enabled = false;
    let lastKey = '';
    let lastPhase = '';

    const getEl = () => document.getElementById('brewCoach');

    function render() {
        const el = getEl();
        if (!el) return;
        const recipe = getRecipe();
        const steps = buildCoachSteps(recipe?.steps);
        if (!enabled || !steps.length) {
            el.classList.add('hidden');
            el.innerHTML = '';
            lastKey = '';
            lastPhase = '';
            return;
        }
        const elapsedMs = getElapsedMs();
        const running = isRunning();
        const t = elapsedMs / 1000;
        const state = coachStateAt(steps, t, { started: running || elapsedMs > 0 });
        const method = recipe?.method || '';

        let tag = '';
        let headline = '';
        let detail = '';
        let after = '';
        if (state.phase === 'idle') {
            tag = 'Ready';
            headline = 'Start the timer';
            after = `First: ${groupActionAt(steps, state.next.startSec, method)} at ${formatMinSec(state.next.startSec)}`;
        } else if (state.phase === 'soon') {
            tag = `In ${Math.max(1, Math.ceil(state.secondsToNext))} s`;
            headline = groupActionAt(steps, state.next.startSec, method);
            detail = state.next.description || '';
            if (state.current) after = `Now: ${coachAction(state.current, method)}`;
        } else if (state.phase === 'now') {
            tag = 'Now';
            // Right after a step starts, also show the steps that began with it.
            headline = t - state.current.startSec < COACH_LEAD_SEC
                ? groupActionAt(steps, state.current.startSec, method)
                : coachAction(state.current, method);
            detail = state.current.description || '';
            if (state.next) after = `Next at ${formatMinSec(state.next.startSec)}: ${groupActionAt(steps, state.next.startSec, method)}`;
            else if (state.current.endSec !== null) after = `Until ${formatMinSec(state.current.endSec)}`;
        } else if (state.phase === 'wait') {
            tag = 'Wait';
            headline = `${groupActionAt(steps, state.next.startSec, method)} at ${formatMinSec(state.next.startSec)}`;
            detail = state.next.description || '';
        } else {
            tag = 'Done';
            headline = 'Recipe finished';
            after = running ? 'Stop the timer when the drawdown ends' : '';
        }
        if (!running && state.phase !== 'idle' && state.phase !== 'done') after = after ? `Paused · ${after}` : 'Paused';

        const phase = state.phase;
        if (phase !== lastPhase && running && (phase === 'soon' || phase === 'now') && typeof navigator.vibrate === 'function') {
            try { navigator.vibrate(phase === 'soon' ? 80 : [60, 60, 60]); } catch { /* not allowed */ }
        }
        lastPhase = phase;

        el.classList.remove('hidden');
        el.dataset.phase = phase;
        const key = [phase, formatClock(elapsedMs), tag, headline, detail, after].join('|');
        if (key === lastKey) return;
        lastKey = key;
        el.innerHTML = `
            <div class="brew-coach-clock" aria-label="Brew time">${formatClock(elapsedMs)}</div>
            <div class="brew-coach-body">
                <div class="brew-coach-tag"><i class="fa-solid fa-bullhorn"></i><span>${esc(tag)}</span></div>
                <div class="brew-coach-headline">${esc(headline)}</div>
                ${detail ? `<div class="brew-coach-detail">${esc(detail)}</div>` : ''}
                ${after ? `<div class="brew-coach-after">${esc(after)}</div>` : ''}
            </div>`;
    }

    return {
        setEnabled(value) {
            enabled = !!value;
            render();
        },
        isEnabled: () => enabled,
        update: render
    };
}
