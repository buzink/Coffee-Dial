import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import * as firestore from 'firebase/firestore';
import { createBrewsRepo } from '../src/features/brews/brews.repo.js';
import { createBeansStockRepoModule } from '../src/features/beans/beans-stock.repo.js';

test('atomic brew, graph and bag updates on independent clients', async (t) => {
    assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'Use the Firestore emulator');
    const env = await initializeTestEnvironment({ projectId: 'demo-coffee-dial' });
    t.after(() => env.cleanup());
    const uid = 'brew-stock-test';
    const makeClient = () => {
        const db = env.authenticatedContext(uid, { email_verified: true }).firestore();
        const dataService = { ...firestore, db };
        const stockRepo = createBeansStockRepoModule({ dataService });
        return { db, stockRepo, ...createBrewsRepo({ dataService, stockRepo, getCurrentUser: () => ({ uid }) }) };
    };
    const first = makeClient();
    const second = makeClient();
    const read = async (group, id) => (await firestore.getDocFromServer(
        firestore.doc(first.db, 'users', uid, group, id)
    )).data();
    const bag = first.reserveId('beans');
    const typeId = first.reserveId('coffeeTypes');
    const id = first.reserveId('coffees');
    const payload = { beanId: bag, weight: 15, createdAt: '2026-10-12T00:00:00.000Z', scaleCapture: { samples: [{ w: 1 }] } };
    const draft = { id, newBag: { stock: 50, coffeeTypeId: typeId }, newType: { id: typeId, data: { roaster: 'Test' } } };
    await first.addCoffee(payload, draft);
    await second.addCoffee(payload, draft);
    assert.equal((await read('beans', bag)).beansLeft, 35);
    assert.equal((await read('beans', bag)).openedDate, payload.createdAt);
    assert.equal((await read('coffeeTypes', typeId)).roaster, 'Test');
    assert.equal((await read('coffees', id)).hasGraph, true);
    assert.equal((await read('coffees', id)).scaleCapture, undefined);
    assert.ok((await read('brewGraphs', id)).payload);
    await Promise.all([
        first.addCoffee({ beanId: bag, weight: 15 }),
        second.addCoffee({ beanId: bag, weight: 20 })
    ]);
    assert.equal((await read('beans', bag)).beansLeft, 0);
    assert.equal((await read('beans', bag)).archived, true);
    const other = await second.addBean({ stock: 100, beansLeft: 123 });
    await second.updateCoffee(id, { beanId: other, weight: 12 });
    assert.equal((await read('beans', bag)).beansLeft, 15);
    assert.equal((await read('beans', other)).beansLeft, 88);
    assert.ok((await read('brewGraphs', id)).payload);
    await assert.rejects(first.updateCoffee(id, { beanId: first.reserveId('beans') }), /no longer exists/);
    assert.equal((await read('coffees', id)).beanId, other);
    await Promise.all([
        first.stockRepo.updateBag(uid, other, { stock: 150 }),
        second.updateCoffee(id, { weight: 19 })
    ]);
    assert.equal((await read('beans', other)).beansLeft, 131);
    const edit = { expectedUpdatedAt: null, newGear: { id: first.reserveId('gear'), data: { name: 'Mill' } } };
    assert.equal((await first.readBrew(id)).weight, 19);
    await first.updateCoffee(id, { weight: 20, updatedAt: 'revision-a' }, edit);
    await first.updateCoffee(id, { weight: 20, updatedAt: 'revision-a' }, edit);
    assert.equal((await read('gear', edit.newGear.id)).name, 'Mill');
    assert.equal((await read('beans', other)).beansLeft, 130);
    await assert.rejects(second.updateCoffee(id, { weight: 25, updatedAt: 'revision-b' }, edit), /changed elsewhere/);
    assert.equal((await first.readBrew(id)).weight, 20);
    await first.deleteCoffee(id);
    assert.equal(await first.readBrew(id), undefined);
    assert.equal(await read('coffees', id), undefined);
    assert.equal(await read('brewGraphs', id), undefined);
    assert.equal((await read('beans', other)).beansLeft, 150);
});
