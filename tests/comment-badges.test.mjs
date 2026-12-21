import { test } from 'node:test';
import assert from 'node:assert/strict';
import syncCommentBadge from '../cloud/google-cloud-functions/notifications-function-source/comment-badge.js';
import { createSessionAuthViewModule } from '../src/features/session-auth-view/session-auth-view.js';

test('a late comment event reconciles the latest surviving comment without resurrecting a deleted photo', async () => {
    let parent = {};
    let comment = { uid: 'other', createdAt: '2026-01-02T00:00:00Z' };
    let writes = 0;
    const photo = {
        collection: name => {
            assert.equal(name, 'comments');
            return { orderBy: (field, order) => {
                assert.deepEqual([field, order], ['createdAt', 'desc']);
                return { limit: n => { assert.equal(n, 1); return 'latest'; } };
            } };
        }
    };
    const db = {
        collection: () => ({ doc: () => photo }),
        runTransaction: run => run({
            get: ref => ref === photo
                ? { exists: !!parent, data: () => parent }
                : { empty: !comment, docs: [{ data: () => comment }] },
            update: (ref, fields) => { assert.equal(ref, photo); parent = fields; writes++; }
        })
    };
    await syncCommentBadge(db, 'photo');
    assert.deepEqual(parent, { lastCommentAt: comment.createdAt, lastCommentByUid: 'other' });
    await syncCommentBadge(db, 'photo');
    assert.equal(writes, 1);
    comment = null;
    await syncCommentBadge(db, 'photo');
    assert.deepEqual(parent, { lastCommentAt: null, lastCommentByUid: null });
    parent = null;
    await syncCommentBadge(db, 'photo');
    assert.equal(writes, 2);
});

test('photo snapshots update badges without opening any per-comment listeners', t => {
    let lastVisit = '2026-01-01';
    let unsubscribe = null;
    const hidden = new Map();
    const listeners = new Map();
    const noop = () => {};
    globalThis.document = { getElementById: id => ({ classList: { toggle: (_, value) => hidden.set(id, value) } }) };
    t.after(() => { delete globalThis.document; });
    const module = createSessionAuthViewModule({
        authService: { auth: {}, provider: {}, signInWithPopup: noop, signOut: noop },
        dataService: {
            db: {}, doc: () => 'user', collection: (_, ...parts) => parts.join('/'),
            setDoc: noop, updateDoc: noop, getDoc: noop, getDocs: noop, orderBy: noop, limit: noop,
            where: field => field, query: (path, field) => path + '/' + field,
            onSnapshot: (key, fn) => { listeners.set(key, fn); return () => listeners.delete(key); }
        },
        getUnsubscribeNotifications: () => unsubscribe,
        setUnsubscribeNotifications: value => { unsubscribe = value; },
        getLastGalleryVisit: () => lastVisit,
        setLastGalleryVisit: value => { lastVisit = value; }
    });
    module.initNotificationListener('me');
    const photos = uid => ({ docs: Array.from({ length: 60 }, (_, id) => ({
        id, data: () => ({ createdAt: '2025-01-01', lastCommentAt: '2026-02-01', lastCommentByUid: uid })
    })) });
    listeners.get('photos/uid')(photos('me'));
    assert.equal(hidden.get('galleryBadge'), true);
    listeners.get('photos/sharedWith')(photos('friend'));
    assert.equal(hidden.get('menuBadge'), false);
    listeners.get('user')({ exists: () => true, data: () => ({ lastGalleryVisit: '2026-03-01' }) });
    assert.equal(hidden.get('galleryBadge'), true);
    assert.equal(listeners.size, 5);
    module.clearNotificationSubscription();
    assert.equal(listeners.size, 0);
});

test('comment handlers resolve direct Firestore events without Firebase params', async () => {
    const { default: resolveCommentIds } = await import('../cloud/google-cloud-functions/notifications-function-source/comment-event.js');
    const ids = { photoId: 'moment', commentId: 'reply' };
    const relative = 'photos/moment/comments/reply';
    const full = 'projects/staging/databases/(default)/documents/' + relative;
    assert.deepEqual(resolveCommentIds({ params: ids }), ids);
    assert.deepEqual(resolveCommentIds({ params: {}, subject: 'documents/' + relative }), ids);
    assert.deepEqual(resolveCommentIds({ document: relative }), ids);
    assert.deepEqual(resolveCommentIds({ data: { value: { name: full } } }), ids);
    assert.deepEqual(resolveCommentIds({ data: { oldValue: { name: full } } }), ids);
    assert.deepEqual(resolveCommentIds({ data: { before: { ref: { path: relative } } } }), ids);
    assert.deepEqual(resolveCommentIds({ data: { message: { attributes: { 'ce-subject': 'documents/' + relative } } } }), ids);
    assert.equal(resolveCommentIds({ subject: 'documents/photos/moment' }), null);
    assert.equal(resolveCommentIds({ subject: 'documents/users/moment/comments/reply' }), null);
});
