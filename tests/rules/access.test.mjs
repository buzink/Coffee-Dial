import { after, before, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, deleteDoc, runTransaction, updateDoc } from 'firebase/firestore';
import { ref, getBytes, uploadBytes, deleteObject } from 'firebase/storage';

let env;
const owner = 'users/owner';
const profile = { integrationPrefs: { removeBg: { enabled: false, apiKey: 'fixture' } } };
const db = uid => uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore();

before(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-coffee-dial' });
    const mine = db('owner');
    await setDoc(doc(mine, owner), profile);
    await setDoc(doc(mine, owner, 'followers/friend'), { uid: 'friend' });
    await setDoc(doc(mine, owner, 'coffees/shared'), { dose: 16 });
    await setDoc(doc(mine, 'publicProfiles/owner'), { uid: 'owner', isPublic: true });
});
after(async () => env?.cleanup());

test('only the owner can read settings, even with credentials on an old profile', async () => {
    for (const path of [owner, owner + '/private/ai', owner + '/private/integrations', owner + '/private/leonardo']) {
        await assertSucceeds(setDoc(doc(db('owner'), path), path === owner ? profile : profile.integrationPrefs));
        await assertSucceeds(getDoc(doc(db('owner'), path)));
        for (const uid of ['friend', 'other', null]) {
            await assertFails(getDoc(doc(db(uid), path)));
            await assertFails(setDoc(doc(db(uid), path), profile));
        }
    }
    await assertSucceeds(getDoc(doc(db('friend'), 'publicProfiles/owner')));
});

test('brew transaction, follower read and revocation', async () => {
    const mine = db('owner');
    const bag = doc(mine, owner, 'beans/bag');
    await setDoc(bag, { beansLeft: 100 });
    await assertSucceeds(runTransaction(mine, async tx => {
        const current = await tx.get(bag);
        tx.update(bag, { beansLeft: current.data().beansLeft - 16 });
        tx.set(doc(mine, owner, 'coffees/new'), { dose: 16 });
        tx.set(doc(mine, owner, 'brewGraphs/new'), { points: [] });
    }));
    const brew = doc(db('friend'), owner, 'coffees/shared');
    await assertSucceeds(getDoc(brew));
    await assertFails(updateDoc(brew, { dose: 99 }));
    await assertFails(getDoc(doc(db('other'), owner, 'coffees/shared')));
    await assertFails(setDoc(doc(db('other'), owner, 'followers/other'), { uid: 'other' }));
    await deleteDoc(doc(mine, owner, 'followers/friend'));
    await assertFails(getDoc(brew));
});

test('photo files are private to the uploader', async () => {
    const file = ctx => ref(ctx.storage(), 'photos/owner/test.png');
    const mine = file(env.authenticatedContext('owner'));
    const bytes = new Uint8Array([1, 2, 3]);
    await assertSucceeds(uploadBytes(mine, bytes, { contentType: 'image/png' }));
    await assertSucceeds(getBytes(mine));
    for (const ctx of [env.authenticatedContext('friend'), env.unauthenticatedContext()]) {
        await assertFails(getBytes(file(ctx)));
        await assertFails(uploadBytes(file(ctx), bytes));
        await assertFails(deleteObject(file(ctx)));
    }
    await assertSucceeds(deleteObject(mine));
});

test('owners can inspect their own grant but no client can issue one', async () => {
    const path = owner + '/entitlements/current';
    await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), path), { mcp: false }));
    await assertSucceeds(getDoc(doc(db('owner'), path)));
    for (const uid of ['owner', 'friend', 'other', null]) {
        if (uid !== 'owner') await assertFails(getDoc(doc(db(uid), path)));
        await assertFails(setDoc(doc(db(uid), path), { mcp: true }));
        await assertFails(deleteDoc(doc(db(uid), path)));
    }
});
