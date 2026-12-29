// Coffee photos. A tool call cannot carry a file (the model would have to write it out as text), so
// create_photo_upload hands out a short-lived upload token for one coffee and the client sends the
// file itself to PUT /upload/photo.
//
// The token names the coffee and the photo it had when the token was issued. Once a photo is saved
// that no longer matches, so a token works for one photo without being stored anywhere.

import { createHash, randomUUID } from 'node:crypto';
import { emailAllowed } from './auth.js';
import { mayUseMcp } from './entitlements.js';
import { NotFoundError, UploadError, ValidationError } from './errors.js';
import { readBytes } from './http-util.js';
import { consumeWriteQuota } from './limits.js';
import { Store } from './store.js';
import { signToken, verifyToken } from './tokens.js';

export const UPLOAD_PATH = '/upload/photo';
const TOKEN_TYPE = 'photo-upload';
const TOKEN_SECONDS = 10 * 60;
const CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const uploadUrl = (cfg) => `${cfg.publicBaseUrl}${UPLOAD_PATH}`;
export const photoOf = (coffee) => coffee?.imageUrl || coffee?.imageURL || '';
const fingerprint = (coffee) => createHash('sha256').update(photoOf(coffee)).digest('base64url');

// The type comes from the bytes, not from the content-type header a client can set to anything.
export function imageType(bytes) {
  const ascii = (from, to) => bytes.subarray(from, to).toString('latin1');
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

// Storage access for photos. Like Store, it only builds paths of the signed-in user, in the same
// place and with the same download link as the app's own uploads.
export function createPhotoStorage(bucket) {
  return {
    async save(uid, coffeeId, bytes, contentType) {
      const path = `photos/${uid}/coffee_type_${coffeeId}_${Date.now()}`;
      const downloadToken = randomUUID();
      await bucket.file(path).save(bytes, {
        resumable: false,
        metadata: { contentType, metadata: { firebaseStorageDownloadTokens: downloadToken } },
      });
      return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${downloadToken}`;
    },
  };
}

export async function createPhotoUpload(store, { cfg, key, email }, { coffeeId, replace = false }) {
  const snap = await store.doc('coffeeTypes', coffeeId).get();
  if (!snap.exists) throw new NotFoundError(`No coffeeTypes document with id ${coffeeId}`);
  const coffee = snap.data();
  if (photoOf(coffee) && !replace) {
    throw new ValidationError('This coffee already has a photo. Ask the user, then call again with replace true to replace it.');
  }
  const token = await signToken(key, {
    typ: TOKEN_TYPE,
    issuer: cfg.publicBaseUrl,
    audience: uploadUrl(cfg),
    expiresInSeconds: TOKEN_SECONDS,
    claims: { sub: store.uid, email, coffeeId, photo: fingerprint(coffee) },
  });
  return {
    coffee: { id: coffeeId, name: coffee.name ?? null, roaster: coffee.roaster ?? null, hasPhoto: !!photoOf(coffee) },
    method: 'PUT',
    url: uploadUrl(cfg),
    headers: { authorization: `Bearer ${token}` },
    expiresInSeconds: TOKEN_SECONDS,
    maxBytes: cfg.maxPhotoBytes,
    contentTypes: CONTENT_TYPES,
    example: `curl --fail-with-body -T <photo file> -H "Authorization: Bearer ${token}" ${uploadUrl(cfg)}`,
  };
}

export async function receivePhoto(req, { cfg, db, key, photos }) {
  let claims;
  try {
    const token = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || '')?.[1];
    claims = await verifyToken(key, token, { typ: TOKEN_TYPE, issuer: cfg.publicBaseUrl, audience: uploadUrl(cfg) });
  } catch {
    throw new UploadError(401, 'The upload link is invalid or expired. Ask for a new one with create_photo_upload.');
  }
  // Checked again here: access can be withdrawn after the link was issued.
  if (!emailAllowed(cfg, claims.email) || (cfg.requireEntitlement && !await mayUseMcp(db, claims.sub))) {
    throw new UploadError(403, 'This account may not upload photos.');
  }

  const bytes = await readBytes(req, cfg.maxPhotoBytes);
  const contentType = imageType(bytes);
  if (!contentType) throw new UploadError(415, `The file must be one of: ${CONTENT_TYPES.join(', ')}.`);

  const store = new Store(db, claims.sub);
  const ref = store.doc('coffeeTypes', claims.coffeeId);
  const assertUnchanged = async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new UploadError(404, 'This coffee no longer exists.');
    if (fingerprint(snap.data()) !== claims.photo) {
      throw new UploadError(409, 'The photo of this coffee changed after this upload link was made. Ask for a new link.');
    }
  };

  // The quota is taken before the file is stored, so failed attempts cannot fill the bucket.
  await db.runTransaction(async (tx) => {
    await assertUnchanged(tx);
    await consumeWriteQuota(store, tx, cfg.writeLimitPerHour);
  });
  const imageUrl = await photos.save(claims.sub, claims.coffeeId, bytes, contentType);
  await db.runTransaction(async (tx) => {
    await assertUnchanged(tx);
    tx.update(ref, { imageUrl, updatedAt: new Date().toISOString() });
  });
  return { saved: true, coffeeId: claims.coffeeId, contentType, bytes: bytes.length };
}
