import { BREW_GRAPH_FIELDS, encodeBrewGraphDoc, splitBrewGraph } from '../../core/brew-graphs.js';

export const createBrewsRepo = ({ dataService, getCurrentUser, stockRepo, onArchive, onCommitted }) => {
    const { db, doc, collection, addDoc, updateDoc, runTransaction, deleteField } = dataService;
    if (typeof getCurrentUser !== 'function') {
        throw new Error('createBrewsRepo requires getCurrentUser');
    }

    const requireUid = () => {
        const uid = getCurrentUser()?.uid;
        if (!uid) throw new Error('User not signed in');
        return uid;
    };

    const graphRef = (uid, brewId) => doc(db, 'users', uid, 'brewGraphs', brewId);

    const reserveId = (name) => doc(collection(db, 'users', requireUid(), name)).id;

    // A read-only transaction requires a server response, even with a warm local cache.
    const readBrew = (id) => {
        const ref = doc(db, 'users', requireUid(), 'coffees', id);
        return runTransaction(db, async tx => (await tx.get(ref)).data());
    };

    const save = async (mode, id, payload, { newBag, newType, newGear, bagPatch, expectedUpdatedAt } = {}) => {
        const uid = requireUid();
        const ref = doc(db, 'users', uid, 'coffees', id);
        const { brew, graph } = splitBrewGraph(payload);
        const now = new Date().toISOString();
        if (mode === 'add') brew.createdAt ||= now;
        const archived = await runTransaction(db, async (tx) => {
            const existing = await tx.get(ref);
            // The same draft reuses its reserved id after an ambiguous acknowledgement.
            if (mode === 'add' && existing.exists()) return;
            if (mode === 'edit' && !existing.exists()) throw new Error('This brew no longer exists.');
            const before = existing.data();
            if (mode === 'edit' && expectedUpdatedAt !== undefined) {
                if (before.updatedAt === brew.updatedAt && brew.updatedAt) return;
                if ((before.updatedAt ?? null) !== expectedUpdatedAt) throw new Error('Brew changed elsewhere.');
            }
            const after = mode === 'delete' ? null : { ...before, ...brew };
            const archivedId = await stockRepo.planBrew(tx, uid, id, before, after, now, newBag);
            if (newGear) tx.set(doc(db, 'users', uid, 'gear', newGear.id), { ...newGear.data, uid });
            if (newType) tx.set(doc(db, 'users', uid, 'coffeeTypes', newType.id), newType.data);
            if (bagPatch) tx.update(doc(db, 'users', uid, 'beans', after.beanId), bagPatch);
            if (!after) {
                tx.delete(ref);
                tx.delete(graphRef(uid, id));
            } else {
                const patch = { ...brew };
                if (graph) {
                    patch.hasGraph = true;
                    if (mode === 'edit') BREW_GRAPH_FIELDS.forEach((field) => { patch[field] = deleteField(); });
                    tx.set(graphRef(uid, id), encodeBrewGraphDoc(graph));
                }
                if (mode === 'edit') tx.update(ref, patch);
                else tx.set(ref, patch);
            }
            return archivedId;
        });
        if (mode !== 'add') {
            try {
                await onCommitted?.(uid, id, mode === 'delete');
            } catch (error) {
                console.error('Brew saved but history refresh failed', error);
            }
        }
        if (archived) {
            try {
                await onArchive?.(archived);
            } catch (error) {
                console.error('Bag archived but pin refresh failed', error);
            }
        }
        return id;
    };

    const addCoffee = (payload, options = {}) => save('add', options.id || reserveId('coffees'), payload, options);
    const updateCoffee = (id, payload, options) => save('edit', id, payload, options);
    const deleteCoffee = (id) => save('delete', id, {});

    const addBean = async (payload) => {
        const uid = requireUid();
        const ref = await addDoc(collection(db, 'users', uid, 'beans'), payload);
        return ref.id;
    };

    const updateBean = async (id, payload) => {
        const uid = requireUid();
        await updateDoc(doc(db, 'users', uid, 'beans', id), payload);
    };

    const addCoffeeType = async (payload) => {
        const uid = requireUid();
        const ref = await addDoc(collection(db, 'users', uid, 'coffeeTypes'), payload);
        return ref.id;
    };

    const addGear = async (payload) => {
        const uid = requireUid();
        const ref = await addDoc(collection(db, 'users', uid, 'gear'), {
            uid,
            ...payload
        });
        return ref.id;
    };

    return {
        reserveId,
        readBrew,
        addBean,
        addCoffee,
        addCoffeeType,
        addGear,
        deleteCoffee,
        updateBean,
        updateCoffee
    };
};
