// Run after deploying syncMomentCommentBadge and before switching the web client.
// No arguments means read-only. Report counts only, never comment or user data.
import { DEFAULT_PROJECT_ID, initDb } from './admin-utils.mjs';
import syncCommentBadge from '../cloud/google-cloud-functions/notifications-function-source/comment-badge.js';

const args = process.argv.slice(2);
if (args.length > 1 || (args.length && args[0] !== '--run')) {
    throw new Error('Usage: node scripts/reconcile-comment-badges.mjs [--run]');
}
const apply = args[0] === '--run';
const db = initDb(DEFAULT_PROJECT_ID);
let checked = 0;
let mismatches = 0;
const photos = db.collection('photos').select('lastCommentAt', 'lastCommentByUid');
for await (const photo of photos.stream()) {
    checked++;
    const latest = await photo.ref.collection('comments').orderBy('createdAt', 'desc').limit(1).get();
    const comment = latest.docs[0]?.data();
    const current = photo.data();
    if ((current.lastCommentAt ?? null) === (comment?.createdAt ?? null) &&
        (current.lastCommentByUid ?? null) === (comment?.uid ?? null)) continue;
    mismatches++;
    if (apply) await syncCommentBadge(db, photo.id);
}
console.log(JSON.stringify({ project: DEFAULT_PROJECT_ID, apply, checked, mismatches }));
