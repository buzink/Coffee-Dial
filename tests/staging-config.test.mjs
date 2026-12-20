import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stagingSources } from '../scripts/staging-config.mjs';

test('staging replaces both entry configurations and rejects partial or production input', async () => {
    const config = { projectId: 'demo-staging', apiKey: 'fixture', appId: '1:11:web:abc',
        storageBucket: 'demo-staging.firebasestorage.app', authDomain: 'demo-staging.firebaseapp.com',
        messagingSenderId: '11', vapidKey: 'fixture' };
    const prepare = stagingSources(JSON.stringify(config));
    for (const name of ['firebase', 'firebase-session']) {
        const built = prepare(await readFile('src/config/' + name + '.js', 'utf8'));
        assert.ok(built.includes('demo-staging'));
        assert.doesNotMatch(built, /coffee-dial-buzink|669572954724/);
    }
    assert.throws(() => stagingSources('{}'));
    assert.throws(() => stagingSources(JSON.stringify({ ...config, messagingSenderId: '669572954724' })));
    assert.throws(() => stagingSources(JSON.stringify({ ...config, storageBucket: 'other.firebasestorage.app' })));
});
