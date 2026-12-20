import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import * as firestore from 'firebase/firestore';
import { subscribeBrewHistory, RECENT_BREWS } from '../../src/features/session-auth-view/brew-history.js';

test('a pinned older brew and tied dates survive real Firestore cursor pagination', { timeout: 15000 }, async t => {
    assert.ok(process.env.FIRESTORE_EMULATOR_HOST);
    const env = await initializeTestEnvironment({ projectId: 'demo-coffee-dial' });
    t.after(() => env.cleanup());
    const uid = 'history-test';
    const db = env.authenticatedContext(uid).firestore();
    const batch = firestore.writeBatch(db);
    const total = RECENT_BREWS * 2 + 5;
    for (let i = 0; i < total; i++) {
        batch.set(firestore.doc(db, 'users', uid, 'coffees', String(i).padStart(3, '0')), {
            createdAt: '2026-01-01T00:00:00.000Z', isActive: i === 0
        });
    }
    await batch.commit();
    const rows = await new Promise((resolve, reject) => {
        const subscription = subscribeBrewHistory({
            dataService: { ...firestore, db }, uid, onError: reject,
            publish: (list, complete) => {
                if (complete) {
                    subscription.close();
                    resolve(list);
                }
            }
        });
    });
    assert.equal(rows.length, total);
    assert.equal(new Set(rows.map(row => row.id)).size, total);
    assert.equal(rows.at(-1).id, '000');
});
