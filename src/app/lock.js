'use strict';

const vaultVersion = 2;
const vaultIterations = 600000;
const vaultMaxData = 24 * 1024 * 1024;
const vaultEncoder = new TextEncoder();

function validLockMode(mode) {
  return mode === 'pin' || mode === 'password';
}

function validCredential(mode, value) {
  if (mode === 'pin') return /^[0-9]{6,64}$/.test(value);
  const length = [...value].length;
  return mode === 'password' && length >= 6 && length <= 256 && value.trim().length > 0;
}

function base64Bytes(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x4000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x4000));
  }
  return btoa(binary);
}

function fromBase64(value) {
  return Uint8Array.from(atob(value), character => character.charCodeAt(0));
}

function validVault(value) {
  const base64Pattern = /^[A-Za-z0-9+/]+={0,2}$/;
  return value?.version === vaultVersion && validLockMode(value.mode) &&
    typeof value.salt === 'string' && value.salt.length === 24 && base64Pattern.test(value.salt) &&
    typeof value.iv === 'string' && value.iv.length === 16 && base64Pattern.test(value.iv) &&
    typeof value.body === 'string' && value.body.length >= 24 && value.body.length % 4 === 0 && value.body.length <= vaultMaxData * 2;
}

async function deriveVaultKey(credential, salt) {
  const bytes = vaultEncoder.encode(credential);
  try {
    const secret = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
    return await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', iterations: vaultIterations, salt },
      secret, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  } finally {
    bytes.fill(0);
  }
}

function vaultCipher(mode, iv) {
  return { name: 'AES-GCM', iv, additionalData: vaultEncoder.encode(`Task Planer saved data v${vaultVersion}/${mode}`), tagLength: 128 };
}

async function sealVault(planner, key, details) {
  const payload = vaultEncoder.encode(JSON.stringify(planner));
  if (payload.length > vaultMaxData) throw new Error('Planner exceeds the protected storage limit.');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const compressed = await new Response(new Blob([payload]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  const cipher = await crypto.subtle.encrypt(vaultCipher(details.mode, iv), key, compressed);
  return { version: vaultVersion, mode: details.mode, salt: details.salt, iv: base64Bytes(iv), body: base64Bytes(new Uint8Array(cipher)) };
}

async function createVault(planner, mode, credential) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveVaultKey(credential, salt);
  const record = await sealVault(planner, key, { mode, salt: base64Bytes(salt) });
  return { key, record };
}

async function openVault(record, credential) {
  if (!validVault(record)) throw new Error('Invalid protected storage format.');
  const salt = fromBase64(record.salt);
  const iv = fromBase64(record.iv);
  if (salt.length !== 16 || iv.length !== 12) throw new Error('Invalid encryption parameters.');
  const key = await deriveVaultKey(credential, salt);
  const compressed = await crypto.subtle.decrypt(vaultCipher(record.mode, iv), key, fromBase64(record.body));
  const reader = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let result = '';
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.length;
      if (size > vaultMaxData) throw new Error('Protected planner is too large.');
      result += decoder.decode(chunk.value, { stream: true });
    }
    result += decoder.decode();
  } finally {
    await reader.cancel();
  }
  return { key, planner: JSON.parse(result) };
}
