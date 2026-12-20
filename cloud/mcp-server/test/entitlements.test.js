import test from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase-admin/firestore';
import { applyEntitlement } from '../src/entitlements.js';
import { mintAccess, resetEmulators, startApp, testConfig } from './helpers.js';

test('entitlements are optional, scoped to the verified uid and rechecked for each request', async t => {
  await resetEmulators();
  assert.equal(testConfig().requireEntitlement, false);
  assert.throws(() => testConfig({ MCP_REQUIRE_ENTITLEMENT: 'yes' }));
  const cfg = testConfig({ MCP_REQUIRE_ENTITLEMENT: 'true' });
  const { db, close, url } = await startApp(cfg);
  t.after(close);
  const uid = 'paying-account';
  const token = await mintAccess(cfg, { uid, email: 'account@example.com' });
  const request = async () => {
    const response = await fetch(url + '/mcp', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
    });
    const data = await response.json();
    if (response.ok) assert.ok(data.result.tools.length);
    else assert.equal(data.error, 'entitlement_required');
    return response.status;
  };
  const grant = { revision: 1, mcp: true, expiresAt: Timestamp.fromMillis(Date.now() + 60000) };
  await applyEntitlement(db, 'other-account', grant);
  assert.equal(await request(), 403);
  await applyEntitlement(db, uid, { ...grant, expiresAt: Timestamp.fromMillis(Date.now() - 10) });
  assert.equal(await request(), 403);
  assert.equal(await applyEntitlement(db, uid, { ...grant, revision: 2 }), true);
  assert.equal(await request(), 200);
  await applyEntitlement(db, uid, { ...grant, revision: 3, mcp: false });
  assert.equal(await applyEntitlement(db, uid, grant), false);
  assert.equal(await applyEntitlement(db, uid, { ...grant, revision: 3 }), false);
  assert.equal(await request(), 403);
});
