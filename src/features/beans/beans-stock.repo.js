import { createBeansStockServiceModule } from './beans-stock.service.js';

export const createBeansStockRepoModule = ({ dataService }) => {
    const { db, doc, collection, query, where, getDocsFromServer, runTransaction } = dataService;
    const { computeBeansLeft, getFirstBrewDateForBean } = createBeansStockServiceModule();

    // The web SDK can only read individual documents through a transaction. Read the
    // bag first and always write it when changing a brew. A concurrent change to that
    // bag then retries the whole callback, including this bag-scoped server query.
    const readBag = async (tx, uid, beanId) => {
        const ref = doc(db, 'users', uid, 'beans', beanId);
        const snapshot = await tx.get(ref);
        if (!snapshot.exists()) return null;
        const result = await getDocsFromServer(query(
            collection(db, 'users', uid, 'coffees'), where('beanId', '==', beanId)
        ));
        return {
            ref,
            bag: { ...snapshot.data(), id: beanId },
            brews: result.docs.map((item) => ({ ...item.data(), id: item.id }))
        };
    };

    const updateBag = (uid, beanId, patch) => runTransaction(db, async (tx) => {
        const current = await readBag(tx, uid, beanId);
        if (!current) throw new Error('This bag no longer exists.');
        const beansLeft = computeBeansLeft({ ...current.bag, ...patch }, current.brews);
        const updates = { ...patch, beansLeft };
        tx.update(current.ref, updates);
        return updates;
    });

    const planBrew = async (tx, uid, id, before, after, now, newBag) => {
        const ids = [...new Set([before?.beanId, after?.beanId].filter(Boolean))];
        const writes = [];
        for (const beanId of ids) {
            const selected = beanId === after?.beanId;
            const creating = selected && newBag;
            const current = creating ? {
                ref: doc(db, 'users', uid, 'beans', beanId),
                bag: { ...newBag, id: beanId },
                brews: []
            } : await readBag(tx, uid, beanId);
            if (!current) {
                if (selected) throw new Error('This bag no longer exists. Choose another bag.');
                continue;
            }
            const { ref, bag, brews } = current;
            const next = brews.filter((brew) => brew.id !== id);
            if (selected) next.push({ ...after, id });
            const beansLeft = computeBeansLeft(bag, next);
            const patch = { beansLeft, updatedAt: now };
            if (selected && !bag.openedDate) patch.openedDate = getFirstBrewDateForBean(beanId, null, null, next) || now;
            if (selected && beansLeft !== null && beansLeft <= 0 && !bag.archived && !bag.frozen) {
                patch.archived = true;
                patch.archivedDate = now;
            }
            writes.push({ ref, patch, creating });
        }
        for (const { ref, patch, creating } of writes) {
            if (creating) tx.set(ref, { ...newBag, ...patch });
            else tx.update(ref, patch);
        }
        return writes.find(({ patch }) => patch.archived)?.ref.id;
    };

    return { planBrew, updateBag };
};
