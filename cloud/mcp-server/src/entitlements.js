// Only trusted backend code may supply these values, after verifying the billing event.
// revision must increase per account, including cancellation and revocation.
import { Timestamp } from 'firebase-admin/firestore';

function entitlementRef(db, uid) {
  if (!uid || typeof uid !== 'string' || uid.includes('/')) throw Error('Invalid account');
  return db.collection('users').doc(uid).collection('entitlements').doc('current');
}

export async function applyEntitlement(db, uid, { revision, expiresAt, mcp }) {
  if (!Number.isSafeInteger(revision) || revision < 1 || !(expiresAt instanceof Timestamp) ||
      typeof mcp !== 'boolean') throw Error('Invalid entitlement');
  const ref = entitlementRef(db, uid);
  return db.runTransaction(async tx => {
    const current = await tx.get(ref);
    if (current.exists && current.get('revision') >= revision) return false;
    tx.set(ref, { revision, expiresAt, mcp });
    return true;
  });
}

export async function mayUseMcp(db, uid) {
  const grant = (await entitlementRef(db, uid).get()).data();
  return grant?.mcp === true && grant.expiresAt instanceof Timestamp && grant.expiresAt.toMillis() > Date.now();
}
