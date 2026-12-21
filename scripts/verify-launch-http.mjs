import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
const origin = new URL(process.env.CIRKIT_AUDIT_URL || 'http://127.0.0.1:33100');
assert.equal(origin.hostname, '127.0.0.1', 'This test only targets a disposable local app');
const get = path => fetch(new URL(path, origin), { redirect: 'manual', signal: AbortSignal.timeout(15000) });
for (const path of ['/', '/privacy', '/terms', '/cookies', '/copyright', '/contact', '/community-guidelines', '/acceptable-use', '/disclaimer', '/robots.txt', '/sitemap.xml']) {
  const r = await get(path);
  assert.equal(r.status, 200, path);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff', path);
  assert.equal(r.headers.get('x-frame-options'), 'DENY', path);
  await r.arrayBuffer();
}
const healthy = await get('/api/health');
assert.equal(healthy.status, 200);
assert.equal((await healthy.json()).status, 'ready');
assert.equal((await get('/api/projects')).status, 401);
const robots = await get('/robots.txt');
assert.match(await robots.text(), /Disallow:\s*\//i, 'Staging must remain non-indexable');
console.log('Public legal routes, security headers, readiness, private API and staging indexing passed.');

// The launcher passes this only for its fresh, disposable database. Never run these
// mutating account checks against an existing app or Neon connection.
if (process.env.CIRKIT_AUDIT_DISPOSABLE_DB === '1') {
  const suffix = randomBytes(8).toString('hex');
  const password = `Audit-${randomBytes(16).toString('hex')}`;
  const legalVersion = '2026-12-21-draft.2';
  const post = (path, data, cookie) => fetch(new URL(path, origin), { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { Origin: origin.origin, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(data) });
  const missingTerms = await post('/api/auth/sign-up/email', { name: 'Synthetic missing terms', email: `unaccepted-${suffix}@example.invalid`, password });
  assert.equal(missingTerms.status, 400, 'Terms acceptance is required');
  const signup = await post('/api/auth/sign-up/email', { name: 'Synthetic audit account', email: `audit-${suffix}@example.invalid`, password, acceptedTermsVersion: legalVersion });
  assert.equal(signup.ok, true, `Signup without age information HTTP ${signup.status}`);
  const cookie = signup.headers.getSetCookie().map(value => value.split(';', 1)[0]).join('; ');
  assert.ok(cookie, 'Signup must issue a session');
  const exportResponse = await fetch(new URL('/api/account/export', origin), { headers: { Cookie: cookie }, redirect: 'manual', signal: AbortSignal.timeout(30000) });
  assert.equal(exportResponse.status, 200, 'Account data export');
  const exported = await exportResponse.json();
  assert.equal(exported.account.email, `audit-${suffix}@example.invalid`);
  assert.equal(exported.account.ageConfirmedAt, null, 'New accounts have no age confirmation');
  const wrongPassword = await post('/api/auth/delete-user', { password: `${password}-wrong` }, cookie);
  assert.equal(wrongPassword.ok, false, 'Incorrect password must not delete the account');
  const removed = await post('/api/auth/delete-user', { password }, cookie);
  assert.equal(removed.ok, true, `Account deletion HTTP ${removed.status}`);
  const after = await fetch(new URL('/api/account/export', origin), { headers: { Cookie: cookie }, redirect: 'manual', signal: AbortSignal.timeout(30000) });
  assert.equal(after.status, 401, 'Deleted session cannot export');
  console.log('Synthetic signup without age information, terms acceptance, data export and password-confirmed account deletion passed.');
}
