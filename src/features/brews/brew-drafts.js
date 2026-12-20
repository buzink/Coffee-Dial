// Store the exact submission before sending it. A reload can happen between the
// server commit and its acknowledgement. Never replay a write on reconnect.
const storeDraft = async (operation) => {
    const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('coffee-dial-brew-drafts', 1);
        request.onupgradeneeded = () => {
            const store = request.result.createObjectStore('drafts', { keyPath: ['uid', 'key'] });
            store.createIndex('owner', 'uid');
        };
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
    });
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction('drafts', 'readwrite');
            const request = operation(tx.objectStore('drafts'));
            tx.oncomplete = () => resolve(request.result);
            tx.onabort = () => reject(tx.error);
        });
    } finally {
        db.close();
    }
};

export const draftStatus = (draft, existing) => {
    if (!draft.edit) return existing ? 'saved' : 'pending';
    if (!existing) return 'conflict';
    if (existing.updatedAt === draft.payload.updatedAt) return 'saved';
    return (existing.updatedAt ?? null) === draft.options.expectedUpdatedAt ? 'pending' : 'conflict';
};

export const createBrewDrafts = ({ repo, getUid, openAppConfirm, showToast }) => {
    const host = document.getElementById('brewDrafts');
    const busy = new Set();
    let revision = 0;
    const forget = draft => storeDraft(store => store.delete([draft.uid, draft.key]));
    const send = async (draft) => {
        if (getUid() !== draft.uid) throw new Error('Account changed.');
        const { id, payload, options } = draft;
        if (draft.edit) await repo.updateCoffee(id, payload, options);
        else await repo.addCoffee(payload, options);
        await forget(draft);
    };

    const render = (draft, version) => {
        const { uid, id, payload } = draft;
        const current = () => version === revision && uid === getUid();
        const row = document.createElement('div');
        row.className = 'mb-3 p-3 rounded-lg bg-coffee-100 dark:bg-[#292524] text-sm text-coffee-800 dark:text-[#d6ccc2]';
        const summary = document.createElement('strong');
        summary.textContent = [draft.edit ? 'Local brew edit' : 'Local brew draft', payload.method,
            payload.weight && payload.weight + ' g', new Date(payload.updatedAt).toLocaleString()].filter(Boolean).join(' · ');
        const details = document.createElement('details');
        const title = document.createElement('summary');
        title.textContent = 'View draft';
        const content = document.createElement('p');
        content.style.overflowWrap = 'anywhere';
        content.textContent = [draft.options.newType?.data?.roaster, payload.drink,
            payload.ratio && '1:' + payload.ratio, payload.time && payload.time + ' s',
            payload.temp && payload.temp + ' °C', payload.grind && 'Grind ' + payload.grind,
            payload.notes, payload.improve].filter(Boolean).join(' · ');
        details.append(title, content);
        const message = document.createElement('p');
        const action = document.createElement('button');
        const discard = document.createElement('button');
        action.type = discard.type = 'button';
        action.className = 'mt-2 px-4 py-3 rounded-lg bg-coffee-700 dark:bg-[#57534e] text-white font-bold';
        discard.className = 'mt-2 px-4 py-3 font-medium';
        discard.textContent = 'Discard draft';
        row.append(summary, details, message, action, discard);
        host.append(row);
        const check = async (save = false) => {
            if (!current() || busy.has(draft.key)) return;
            action.disabled = discard.disabled = true;
            action.textContent = 'Check again';
            action.onclick = () => check();
            message.textContent = 'Checking whether this brew was saved…';
            try {
                if (!navigator.onLine) throw new Error('Offline');
                const status = draftStatus(draft, await repo.readBrew(id));
                if (!current()) return;
                if (status === 'conflict') {
                    message.textContent = 'This brew changed or was deleted elsewhere. Your draft will not overwrite it.';
                    return;
                }
                if (status === 'pending' && !save) {
                    message.textContent = 'Only on this device. Save to update your brews and stock.';
                    action.textContent = 'Save brew';
                    action.onclick = () => check(true);
                    return;
                }
                if (status === 'saved') await forget(draft);
                else await send(draft);
                if (current()) {
                    row.remove();
                    showToast('Brew saved. Check photos and pins separately.');
                }
            } catch {
                if (current()) message.textContent = 'Saved on this device. Check your connection before retrying.';
            } finally {
                action.disabled = discard.disabled = false;
            }
        };
        discard.onclick = async () => {
            const confirmed = await openAppConfirm({
                title: 'Discard local draft?', message: 'This only removes the copy on this device.',
                confirmLabel: 'Discard', cancelLabel: 'Keep draft', danger: true
            });
            if (!confirmed || !current() || discard.disabled) return;
            try {
                await forget(draft);
                row.remove();
            } catch {
                message.textContent = 'Could not remove the local draft.';
            }
        };
        void check();
    };

    const refresh = async () => {
        const uid = getUid();
        const version = ++revision;
        host.replaceChildren();
        if (!uid) return;
        try {
            const drafts = await storeDraft(store => store.index('owner').getAll(uid));
            if (version !== revision || uid !== getUid()) return;
            for (const draft of drafts) if (!busy.has(draft.key)) render(draft, version);
        } catch {
            if (version === revision) showToast('Local brew drafts are unavailable on this device.');
        }
    };
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    const submit = async (draft) => {
        draft.key = crypto.randomUUID();
        busy.add(draft.key);
        try {
            try {
                await storeDraft(store => store.put(draft));
            } catch {
                throw new Error('Local storage unavailable. Keep this form open and free some space.');
            }
            if (navigator.onLine) {
                try {
                    await send(draft);
                    return true;
                } catch {
                    // The transaction may have committed. Resolve it by reading from the server.
                }
            }
            return false;
        } finally {
            busy.delete(draft.key);
            void refresh();
        }
    };
    return { refresh, submit };
};
