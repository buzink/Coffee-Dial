import { test } from 'node:test';
import assert from 'node:assert/strict';
import { subscribeBrewHistory, RECENT_BREWS } from '../src/features/session-auth-view/brew-history.js';

const item = (id, fields = {}) => ({
    id: String(id), exists: () => true,
    data: () => ({ createdAt: new Date(Number(id) * 1000).toISOString(), ...fields })
});
const range = (n, start = n) => Array.from({ length: n }, (_, i) => item(start - i));
const snap = (docs, fromCache = false, changes = docs.map(doc => ({ type: 'added', doc }))) => ({
    docs, size: docs.length, metadata: { fromCache }, docChanges: () => changes
});
const flush = () => new Promise(resolve => setImmediate(resolve));
function harness(extra = {}) {
    const listeners = new Map();
    const seen = [];
    const errors = [];
    const service = {
        db: {}, collection: (_, ...parts) => parts.join('/'), doc: (_, id) => id,
        query: (...parts) => parts,
        orderBy: (...args) => args, where: (...args) => args,
        startAfter: doc => doc.id, limit: n => n,
        onSnapshot(q, options, next) {
            assert.equal(options.includeMetadataChanges, true);
            listeners.set(q[1][0], { q, next });
            return () => listeners.delete(q[1][0]);
        },
        ...extra
    };
    const subscription = subscribeBrewHistory({
        uid: 'user',
        dataService: service,
        publish: (rows, complete) => seen.push({ rows, complete }),
        onError: e => errors.push(e)
    });
    const recent = listeners.get('createdAt').next;
    const pins = listeners.get('isActive').next;
    return { subscription, listeners, errors, seen, recent, pins, last: () => seen.at(-1) };
}

test('recent and pinned live windows merge one-shot archive pages without duplicates', async () => {
    const requests = [];
    const h = harness({ getDocs: async q => {
        requests.push(q);
        return snap(q[2] === '121' ? range(120) : []);
    } });
    assert.equal(h.listeners.size, 2);
    assert.deepEqual(h.listeners.get('createdAt').q, ['users/user/coffees', ['createdAt', 'desc'], RECENT_BREWS]);
    assert.deepEqual(h.listeners.get('isActive').q, ['users/user/coffees', ['isActive', '==', true]]);
    h.pins(snap([item(8, { isActive: true })]));
    h.recent(snap(range(120, 240)));
    await flush();
    assert.deepEqual(requests.map(q => q.slice(2)), [['121', 120], ['1', 120]]);
    assert.equal(h.last().complete, true);
    assert.deepEqual(h.last().rows.map(row => row.id), range(240).map(doc => doc.id));
    assert.equal(h.last().rows.at(-8).isActive, true);
    const first = h.last().rows[0];
    h.recent(snap([], false, [{ type: 'modified', doc: item(195, { rating: 5 }) }]));
    assert.equal(h.last().rows[0], first);
    assert.equal(h.last().rows.find(row => row.id === '195').rating, 5);
    assert.equal(requests.length, 2);
    assert.deepEqual(h.errors, []);
});

test('metadata confirmation replaces stale cache pages and keeps late cache results out', async () => {
    const pending = Promise.withResolvers();
    const h = harness({ getDocsFromCache: () => pending.promise, getDocs: async () => snap([item(3)]) });
    const docs = range(120, 240);
    h.recent(snap(docs, true));
    h.pins(snap([], true));
    assert.equal(h.last().complete, false);
    h.recent(snap(docs, false, []));
    h.pins(snap([]));
    await flush();
    pending.resolve(snap([item(4)], true));
    await flush();
    assert.equal(h.last().complete, true);
    assert.equal(h.last().rows.at(-1).id, '3');
    assert.deepEqual(h.errors, []);
});

test('displaced brews survive, deleted rows disappear and unpinned rows refresh individually', async () => {
    const h = harness({ getDoc: async id => id === '2' ? { exists: () => false } : item(id, { isActive: false }) });
    h.recent(snap([item(2), item(1)]));
    h.pins(snap([item(9, { isActive: true })]));
    h.recent(snap([], false, [
        { type: 'removed', doc: item(1) },
        { type: 'removed', doc: item(2) },
        { type: 'added', doc: item(3) }
    ]));
    h.pins(snap([], false, [{ type: 'removed', doc: item(9) }]));
    await flush();
    assert.deepEqual(h.last().rows.map(row => row.id), ['9', '3', '1']);
    assert.equal(h.last().rows[0].isActive, false);
    assert.deepEqual(h.errors, []);
});

test('local archive edits and deletes win over a page in flight and ignore other owners', async () => {
    const pending = Promise.withResolvers();
    const h = harness({ getDocs: () => pending.promise, getDoc: async id => item(id, { rating: 4 }) });
    h.recent(snap(range(120, 240)));
    h.pins(snap([]));
    await h.subscription.committed('user', '9', false);
    h.subscription.committed('other', '9', true);
    h.subscription.committed('user', '2', true);
    pending.resolve(snap([item(9), item(2)]));
    await flush();
    assert.equal(h.last().rows.at(-1).rating, 4);
    assert.equal(h.last().rows.length, 121);
    assert.deepEqual(h.errors, []);
});

test('teardown discards late results and detaches both listeners', async () => {
    const pending = Promise.withResolvers();
    const h = harness({ getDocs: () => pending.promise });
    h.pins(snap([]));
    h.recent(snap(range(120)));
    h.subscription.close();
    const previous = h.seen.length;
    pending.resolve(snap([item(0)]));
    await flush();
    assert.equal(h.seen.length, previous);
    assert.equal(h.listeners.size, 0);
    assert.deepEqual(h.errors, []);
});

test('bulk import and gear refresh replace only the current owner archive', async () => {
    let calls = 0;
    const h = harness({ getDocs: async () => snap([item(++calls)]) });
    h.pins(snap([]));
    h.recent(snap(range(120, 240)));
    await flush();
    await h.subscription.refreshArchive('someone-else');
    assert.equal(h.last().rows.at(-1).id, '1');
    await h.subscription.refreshArchive('user');
    assert.equal(h.last().rows.at(-1).id, '2');
    assert.equal(h.last().rows.length, 121);
    assert.deepEqual(h.errors, []);
});

test('reconnection recovers external archive changes without trusting offline metadata', async () => {
    let calls = 0;
    const h = harness({ getDocs: async () => snap([item(++calls)]) });
    const recent = range(120, 240);
    h.pins(snap([]));
    h.recent(snap(recent));
    await flush();
    assert.equal(h.last().rows.at(-1).id, '1');
    h.recent(snap(recent, true, []));
    assert.equal(h.last().complete, false);
    h.recent(snap(recent, false, []));
    await flush();
    assert.equal(h.last().rows.at(-1).id, '2');
    assert.equal(h.last().complete, true);
    assert.deepEqual(h.errors, []);
});
