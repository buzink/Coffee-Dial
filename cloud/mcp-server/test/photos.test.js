// Photo upload: the tool hands out a link, PUT /upload/photo stores the file and links it to the coffee.

import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { call, connectMcp, mintAccess, resetEmulators, seed, startApp, testConfig } from './helpers.js';

const cfg = testConfig({ MCP_MAX_PHOTO_BYTES: '2000', MCP_WRITE_LIMIT_PER_HOUR: '3' });
const UID = 'photo-uid';
const PNG = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.alloc(100, 1)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100, 2)]);

let app;
let client;
let access;

before(async () => {
  app = await startApp(cfg);
  access = await mintAccess(cfg, { uid: UID, email: 'photo@example.com' });
  client = await connectMcp(app.url, access);
});
after(async () => {
  await client.close();
  await app.close();
});
beforeEach(async () => {
  await resetEmulators();
  await app.bucket.deleteFiles({ force: true });
  await seed(app.db, UID, 'coffeeTypes', 'c1', { name: 'Blend', roaster: 'Roaster', imageUrl: '' });
});

const link = async (args = {}) => {
  const r = await call(client, 'create_photo_upload', { coffeeId: 'c1', ...args });
  assert.equal(r.isError, false, r.text);
  return r.data;
};
// The link carries the public base URL; the test app listens on a free port instead.
const upload = (target, body, headers = target.headers) =>
  fetch(app.url + new URL(target.url).pathname, { method: target.method, headers, body });
const coffee = async (id = 'c1') => (await app.db.doc(`users/${UID}/coffeeTypes/${id}`).get()).data();
const files = async () => (await app.bucket.getFiles())[0];

describe('photo upload', () => {
  it('asking for a link changes nothing', async () => {
    await link();
    assert.equal((await coffee()).imageUrl, '');
    assert.equal((await files()).length, 0);
  });

  it('stores the file under the user and links it to the coffee', async () => {
    const response = await upload(await link(), PNG);
    assert.equal(response.status, 200, await response.clone().text());
    const [file] = await files();
    assert.match(file.name, new RegExp(`^photos/${UID}/coffee_type_c1_\\d+$`));
    assert.deepEqual((await file.download())[0], PNG);
    const stored = await coffee();
    const url = new URL(stored.imageUrl);
    assert.equal(decodeURIComponent(url.pathname), `/v0/b/${app.bucket.name}/o/${file.name}`);
    assert.equal(stored.name, 'Blend');
    // The saved link must open without signing in, the way the app shows it.
    const shown = await fetch(`http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}${url.pathname}${url.search}`);
    assert.equal(shown.status, 200);
    assert.equal(shown.headers.get('content-type'), 'image/png');
    assert.equal((await call(client, 'list_coffees')).data.items[0].hasPhoto, true);
  });

  it('a link works once', async () => {
    const target = await link();
    assert.equal((await upload(target, PNG)).status, 200);
    assert.equal((await upload(target, JPEG)).status, 409);
    assert.equal((await files()).length, 1);
  });

  it('two uploads at the same time save one photo', async () => {
    const target = await link();
    const statuses = (await Promise.all([upload(target, PNG), upload(target, JPEG)])).map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 409]);
  });

  it('replaces an existing photo only when asked', async () => {
    await upload(await link(), PNG);
    const first = (await coffee()).imageUrl;
    const refused = await call(client, 'create_photo_upload', { coffeeId: 'c1' });
    assert.match(refused.text, /already has a photo/);
    assert.equal((await upload(await link({ replace: true }), JPEG)).status, 200);
    assert.notEqual((await coffee()).imageUrl, first);
  });

  it('refuses files that are not images, whatever the content type says', async () => {
    const target = await link();
    const response = await upload(target, '<svg onload="alert(1)"></svg>', { ...target.headers, 'content-type': 'image/png' });
    assert.equal(response.status, 415);
    assert.equal((await files()).length, 0);
  });

  it('refuses a file over the size limit', async () => {
    assert.equal((await upload(await link(), Buffer.concat([PNG, Buffer.alloc(2000)]))).status, 413);
    assert.equal((await files()).length, 0);
  });

  it('refuses a missing token, a changed token and a normal access token', async () => {
    const target = await link();
    assert.equal((await upload(target, PNG, {})).status, 401);
    assert.equal((await upload(target, PNG, { authorization: `${target.headers.authorization}x` })).status, 401);
    assert.equal((await upload(target, PNG, { authorization: `Bearer ${access}` })).status, 401);
  });

  it('an upload token does not open the MCP endpoint', async () => {
    const { headers } = await link();
    const response = await fetch(`${app.url}/mcp`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: '{}' });
    assert.equal(response.status, 401);
  });

  it('cannot reach a coffee of another user', async () => {
    await seed(app.db, 'someone-else', 'coffeeTypes', 'theirs', { name: 'Theirs' });
    const r = await call(client, 'create_photo_upload', { coffeeId: 'theirs' });
    assert.equal(r.isError, true);
    assert.match(r.text, /No coffeeTypes document/);
  });

  it('refuses an account that was taken off the allowlist after the link was made', async () => {
    const target = await link();
    const strict = await startApp(testConfig({ ALLOWED_EMAIL: 'only@example.com' }));
    try {
      const response = await fetch(`${strict.url}/upload/photo`, { method: 'PUT', headers: target.headers, body: PNG });
      assert.equal(response.status, 403);
    } finally {
      await strict.close();
    }
  });

  it('counts uploads against the write limit', async () => {
    for (let i = 0; i < 3; i += 1) assert.equal((await upload(await link({ replace: true }), PNG)).status, 200);
    assert.equal((await upload(await link({ replace: true }), PNG)).status, 429);
    assert.equal((await files()).length, 3);
  });

  it('only accepts PUT', async () => {
    assert.equal((await fetch(`${app.url}/upload/photo`)).status, 405);
  });
});
