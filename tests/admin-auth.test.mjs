import test from 'node:test';
import assert from 'node:assert/strict';
import { requireAdmin, validPassword } from '../supabase/functions/_shared/admin-auth.mjs';

function mock({user = {id: 'verified-user'}, authError = null, role = 'admin', roleError = null, fail = false} = {}) {
  const calls = [];
  const client = {
    auth: { async getUser(token) { calls.push(['token', token]); if (fail) throw Error('network'); return {data: {user}, error: authError}; }},
    from(table) { calls.push(['table', table]); return this; },
    select(field) { calls.push(['select', field]); return this; },
    eq(field, value) { calls.push([field, value]); return this; },
    async maybeSingle() { return {data: role ? {role} : null, error: roleError}; }
  };
  return {calls, client};
}
const request = (auth, method = 'POST') => new Request('https://example.invalid/admin', {method, headers: auth ? {Authorization: auth} : {}});
test('rejects missing and malformed credentials before querying', async () => {
  for (const header of [undefined, 'Basic abc', 'Bearer a b']) {
    const {calls, client} = mock();
    assert.equal((await requireAdmin(request(header), client)).status, 401);
    assert.deepEqual(calls, []);
  }
});
test('rejects unsafe method', async () => {
  const {calls, client} = mock();
  assert.equal((await requireAdmin(request('Bearer token', 'GET'), client)).status, 405);
  assert.deepEqual(calls, []);
});
test('rejects invalid token', async () => {
  const {calls, client} = mock({authError: Error('invalid')});
  assert.equal((await requireAdmin(request('Bearer token'), client)).status, 401);
  assert.equal(calls.length, 1);
});
test('rejects authenticated non-admin', async () => {
  const {client} = mock({role: 'dolgozo'});
  assert.equal((await requireAdmin(request('Bearer token'), client)).status, 403);
});
test('fails closed on unavailable Auth or role lookup', async () => {
  for (const settings of [{fail: true}, {roleError: Error('db down')}]) {
    const {client} = mock(settings);
    assert.equal((await requireAdmin(request('Bearer token'), client)).status, 503);
  }
});
test('validates actual user and checks admin role from database', async () => {
  const {calls, client} = mock();
  assert.equal(await requireAdmin(request('Bearer token'), client), null);
  assert.deepEqual(calls, [['token','token'],['table','user_roles'],['select','role'],['user_id','verified-user'],['role','admin']]);
});
test('password boundary checks', () => {
  assert.equal(validPassword('x'.repeat(11)), false);
  assert.equal(validPassword('x'.repeat(12)), true);
  assert.equal(validPassword('x'.repeat(72)), true);
  assert.equal(validPassword('x'.repeat(73)), false);
  assert.equal(validPassword(null), false);
});

test('password byte limit rejects Unicode overflow', () => {
  assert.equal(validPassword('é'.repeat(36)), true);
  assert.equal(validPassword('é'.repeat(37)), false);
});
