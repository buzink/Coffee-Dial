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

const projectId = 'coffee-dial-buzink-staging';
const staging = {
    projectId, apiKey: 'fixture-web', appId: '1:528723526745:web:abcd',
    storageBucket: projectId + '.firebasestorage.app', authDomain: projectId + '.firebaseapp.com',
    messagingSenderId: '528723526745', vapidKey: 'fixture-push'
};

for (const name of ['firebase', 'firebase-session']) {
    test(name + ' accepts the staging project and rejects leftover production references', async () => {
        const source = await readFile('src/config/' + name + '.js', 'utf8');
        const prepare = stagingSources(JSON.stringify(staging));
        const built = prepare(source);
        const { vapidKey, ...expected } = staging;
        assert.deepEqual(JSON.parse(built.match(/const firebaseConfig = (\{[^}]+\});/)[1]), expected);
        if (name === 'firebase') assert.ok(built.includes(JSON.stringify(vapidKey)));
        for (const value of ['coffee-dial-buzink', 'coffee-dial-buzink.firebaseapp.com',
            'coffee-dial-buzink.firebasestorage.app', '669572954724']) {
            assert.throws(() => prepare(source + '\nconst other = "' + value + '";'), /Refusing/);
        }
        if (name === 'firebase') {
            assert.throws(() => prepare(source.replace('const WEB_PUSH_VAPID_KEY', 'let WEB_PUSH_VAPID_KEY')));
        }
        assert.throws(() => prepare(source.replace('const firebaseConfig', 'let firebaseConfig')));
        for (const [field, pattern] of [['apiKey', /apiKey:\s*'([^']+)'/], ['vapidKey', /WEB_PUSH_VAPID_KEY = '([^']+)'/]]) {
            const production = source.match(pattern)?.[1];
            if (production) assert.throws(() => stagingSources(JSON.stringify({ ...staging, [field]: production }))(source));
        }
    });
}

test('rejects mixed staging project identifiers and production credentials', () => {
    for (const mismatch of [
        { projectId: 'coffee-dial-buzink' }, { authDomain: 'coffee-dial-buzink.firebaseapp.com' },
        { storageBucket: 'coffee-dial-buzink.firebasestorage.app' }, { vapidKey: '' },
        { appId: '1:669572954724:web:abcd' }, { appId: '1:528723526745:web:' },
        { messagingSenderId: '11', appId: '1:11:web:abc' }
    ]) assert.throws(() => stagingSources(JSON.stringify({ ...staging, ...mismatch })));
});

test('staging can explicitly disable push without a VAPID key', async () => {
    const { vapidKey, ...config } = staging;
    const source = await readFile('src/config/firebase.js', 'utf8');
    const withoutPush = stagingSources(JSON.stringify({ ...config, pushEnabled: false }))(source);
    assert.match(withoutPush, /const WEB_PUSH_VAPID_KEY = "";/);
    assert.throws(() => stagingSources(JSON.stringify(config)));
    assert.throws(() => stagingSources(JSON.stringify({ ...config, pushEnabled: false, vapidKey })));
});
