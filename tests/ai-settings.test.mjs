import test from 'node:test';
import assert from 'node:assert/strict';
import { createAiSettingsStore } from '../src/core/ai-settings.js';

test('a late private settings read cannot cross an account change', async () => {
    let uid = 'first';
    const pending = new Map();
    const cache = new Map();
    const settings = createAiSettingsStore({
        getCurrentUser: () => ({ uid }),
        storage: { getItem: key => cache.get(key), setItem: (key, value) => cache.set(key, value) },
        dataService: {
            db: {}, doc: (_, ...parts) => parts.join('/'), setDoc: async () => {},
            getDoc: path => new Promise(resolve => pending.set(path, resolve))
        }
    });
    const first = settings.load();
    uid = 'second';
    const second = settings.load();
    const respond = name => pending.get('users/' + name + '/private/ai')({
        exists: () => true, data: () => ({ geminiApiKey: 'fixture-' + name })
    });
    respond('second');
    assert.equal((await second).geminiApiKey, 'fixture-second');
    respond('first');
    assert.equal((await first).geminiApiKey, '');
    assert.equal(cache.size, 1);
});
