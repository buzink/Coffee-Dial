import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { initDb } from '../../scripts/admin-utils.mjs';

test('private settings migration is dry by default and never overwrites a conflict', async () => {
    assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(127\.0\.0\.1|localhost):\d+$/);
    const db = initDb('demo-coffee-dial');
    const root = db.doc('users/migration-test');
    const dest = root.collection('private').doc('integrations');
    const prefs = { removeBg: { enabled: true, apiKey: 'fixture-only' } };
    const run = async (...flags) => {
        const { stdout } = await promisify(execFile)(process.execPath, ['scripts/migrate-private-integrations.mjs', ...flags]);
        assert.ok(!stdout.includes('fixture-only'));
    };
    await root.set({ integrationPrefs: prefs, displayName: 'Owner' });
    await run();
    assert.equal((await dest.get()).exists, false);
    await run('--run');
    assert.deepEqual((await dest.get()).data(), prefs);
    assert.deepEqual((await root.get()).data(), { displayName: 'Owner' });
    await run('--run');
    await root.update({ integrationPrefs: { removeBg: { enabled: false, apiKey: '' } } });
    await assert.rejects(run('--run'), { code: 1 });
    assert.deepEqual((await dest.get()).data(), prefs);
    assert.ok((await root.get()).get('integrationPrefs'));
});
