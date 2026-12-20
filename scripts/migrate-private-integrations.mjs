// Run only after profile reads are owner-only. Never print identities or credentials.
import { FieldValue } from 'firebase-admin/firestore';
import { DEFAULT_PROJECT_ID, initDb } from './admin-utils.mjs';
import { normalizeIntegrationPreferences } from '../src/core/integration-preferences.js';
import { isDeepStrictEqual } from 'node:util';

const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || args[0] !== '--run')) throw Error('Expected [--run]');
const apply = args.length === 1;
const project = process.env.FIRESTORE_EMULATOR_HOST ? 'demo-coffee-dial' : DEFAULT_PROJECT_ID;
const db = initDb(project);
const counts = { project, apply, scanned: 0, pending: 0, conflicts: 0, migrated: 0 };
for (const user of (await db.collection('users').select().get()).docs) {
    counts.scanned++;
    const privateRef = user.ref.collection('private').doc('integrations');
    const result = await db.runTransaction(async tx => {
        const profile = await tx.get(user.ref);
        const prefs = profile.get('integrationPrefs');
        if (prefs === undefined) return null;
        const normalized = normalizeIntegrationPreferences(prefs);
        const existing = await tx.get(privateRef);
        if (!isDeepStrictEqual(prefs, normalized) ||
            (existing.exists && !isDeepStrictEqual(existing.data(), normalized))) return 'conflicts';
        if (!apply) return 'pending';
        if (!existing.exists) tx.create(privateRef, normalized);
        tx.update(user.ref, { integrationPrefs: FieldValue.delete() });
        return 'migrated';
    }, { readOnly: !apply });
    if (result) counts[result]++;
}
console.log(JSON.stringify(counts));
if (counts.conflicts) process.exitCode = 1;
