// Keep the recent window and all pins live. Older rows still feed counts,
// filters and automatic pinning. Read those once in pages, never as a listener.
export const RECENT_BREWS = 120;

export function subscribeBrewHistory({ dataService, uid, publish, onError }) {
    const { db, collection, query, where, orderBy, startAfter, limit, onSnapshot, getDocs, getDocsFromCache, getDoc, doc } = dataService;
    const ref = collection(db, 'users', uid, 'coffees');
    const order = orderBy('createdAt', 'desc');
    const rows = new Map();
    const pending = new Map();
    const windows = { recent: new Set(), pinned: new Set() };
    const seen = new Set();
    const confirmed = new Set();
    let closed = false;
    let latestRecent = null;
    let archiveVersion = 0;
    let loading = false;
    let archiveConfirmed = false;
    let ordered = [];
    let pageChanges = null;

    const remove = id => {
        rows.delete(id);
        const index = ordered.findIndex(row => row.id === id);
        if (index >= 0) ordered.splice(index, 1);
    };
    const put = snap => {
        const row = { ...snap.data(), id: snap.id };
        if (rows.has(row.id)) remove(row.id);
        let low = 0;
        let high = ordered.length;
        while (low < high) {
            const middle = (low + high) >>> 1;
            const other = ordered[middle];
            if (other.createdAt > row.createdAt || (other.createdAt === row.createdAt && other.id > row.id)) low = middle + 1;
            else high = middle;
        }
        ordered.splice(low, 0, row);
        rows.set(row.id, row);
    };
    const redraw = () => {
        if (!closed && seen.size === 2) publish(ordered.slice(), confirmed.size === 2 && archiveConfirmed);
    };

    // Leaving a limited query can mean deletion, unpinning or simply being
    // displaced by a newer brew. Reconcile only the document that left.
    const refresh = async id => {
        const token = {};
        pending.set(id, token);
        pageChanges?.add(id);
        try {
            const snap = await getDoc(doc(ref, id));
            if (closed || pending.get(id) !== token) return;
            if (snap.exists()) put(snap);
            else remove(id);
            redraw();
        } catch (error) {
            if (!closed && pending.get(id) === token) onError(error);
        } finally {
            if (pending.get(id) === token) pending.delete(id);
        }
    };

    const loadArchive = async (snapshot, cached) => {
        const version = ++archiveVersion;
        const changes = new Set(pending.keys());
        pageChanges = changes;
        loading = true;
        try {
            const archive = [];
            let cursor = snapshot.docs.at(-1);
            if (snapshot.size === RECENT_BREWS) {
                for (;;) {
                    const pageQuery = query(ref, order, startAfter(cursor), limit(RECENT_BREWS));
                    const page = await (cached ? getDocsFromCache(pageQuery) : getDocs(pageQuery));
                    if (closed || version !== archiveVersion) return;
                    if (!cached && page.metadata.fromCache) return;
                    archive.push(...page.docs);
                    if (page.size < RECENT_BREWS) break;
                    cursor = page.docs.at(-1);
                }
            }
            const keep = id => windows.recent.has(id) || windows.pinned.has(id) || changes.has(id);
            ordered = ordered.filter(row => keep(row.id));
            rows.clear();
            ordered.forEach(row => rows.set(row.id, row));
            for (const item of archive) {
                if (!keep(item.id)) put(item);
            }
            archiveConfirmed = !cached;
            redraw();
        } catch (error) {
            if (!closed && version === archiveVersion && !cached) onError(error);
        } finally {
            if (version === archiveVersion) {
                loading = false;
                pageChanges = null;
            }
        }
    };

    const listen = (key, q) => onSnapshot(q, { includeMetadataChanges: true }, snapshot => {
        if (closed) return;
        const cached = snapshot.metadata.fromCache;
        const first = !seen.has(key);
        const server = !cached && !confirmed.has(key);
        seen.add(key);
        if (cached) {
            confirmed.delete(key);
            // After a disconnect, reconcile archive edits missed on another device.
            if (key === 'recent') archiveConfirmed = false;
        } else {
            confirmed.add(key);
        }
        const changes = snapshot.docChanges();
        for (const { type, doc: item } of changes) {
            const id = item.id;
            pending.delete(id);
            pageChanges?.add(id);
            if (type !== 'removed') {
                windows[key].add(id);
                put(item);
            } else {
                windows[key].delete(id);
                if (!windows.recent.has(id) && !windows.pinned.has(id)) void refresh(id);
            }
        }
        if (first || server || changes.length || cached) redraw();
        if (key !== 'recent') return;
        latestRecent = snapshot;
        if (archiveConfirmed) return;
        // Never start a network page at a potentially incomplete cache cursor.
        if (cached && (!first || !getDocsFromCache)) return;
        if (!loading || server) void loadArchive(snapshot, cached);
    }, error => { if (!closed) onError(error); });

    const recent = listen('recent', query(ref, order, limit(RECENT_BREWS)));
    const pinned = listen('pinned', query(ref, where('isActive', '==', true)));
    return {
        refreshArchive(owner) {
            if (closed || uid !== owner || !latestRecent || latestRecent.metadata.fromCache) return;
            archiveConfirmed = false;
            return loadArchive(latestRecent, false);
        },
        committed(owner, id, deleted) {
            if (closed || owner !== uid || windows.recent.has(id) || windows.pinned.has(id)) return;
            if (!deleted) return refresh(id);
            pending.delete(id);
            pageChanges?.add(id);
            remove(id);
            redraw();
        },
        close() {
            closed = true;
            recent();
            pinned();
        }
    };
}
