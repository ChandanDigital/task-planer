const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const source = fs.readFileSync(path.join(__dirname, '../src/app/lock.js'), 'utf8');
const lock = vm.runInNewContext(`${source}\n({ createVault, openVault, sealVault, validCredential, validVault })`, {
  crypto: webcrypto, TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, btoa, atob
});

test('PIN and password length rules', () => {
  assert.equal(lock.validCredential('pin', '012345'), true);
  assert.equal(lock.validCredential('pin', '12345'), false);
  assert.equal(lock.validCredential('pin', '12345a'), false);
  assert.equal(lock.validCredential('password', 'five!'), false);
  assert.equal(lock.validCredential('password', ' six-letters'), true);
});

test('encrypted storage round trips Unicode and refuses a wrong credential or a changed record', async () => {
  const planner = { version: 1, tasks: [{ name: 'Private task • নমুনা' }], categories: [] };
  const created = await lock.createVault(planner, 'pin', '012345');
  assert.equal(lock.validVault(created.record), true);
  assert.equal(JSON.stringify(created.record).includes('Private task'), false);
  assert.equal(JSON.stringify((await lock.openVault(created.record, '012345')).planner), JSON.stringify(planner));
  await assert.rejects(lock.openVault(created.record, '654321'));
  await assert.rejects(lock.openVault({ ...created.record, mode: 'password' }, '012345'));
  const changed = Buffer.from(created.record.body, 'base64');
  changed[0] ^= 1;
  await assert.rejects(lock.openVault({ ...created.record, body: changed.toString('base64') }, '012345'));
  const saved = await lock.sealVault(planner, created.key, created.record);
  assert.notEqual(saved.iv, created.record.iv);
  assert.notEqual(saved.body, created.record.body);
});
