/**
 * Canonical JSON serialization (deterministic key ordering, no whitespace)
 * for cryptographic hashing and Ed25519 digital signatures.
 */
export function canonicalizeJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalizeJson(item)).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return (
    '{' +
    keys.map((k) => `${JSON.stringify(k)}:${canonicalizeJson(obj[k])}`).join(',') +
    '}'
  );
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const encoded = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded as BufferSource);
  return toHex(new Uint8Array(hashBuffer));
}

export async function hashCanonicalPayload(payload: unknown): Promise<string> {
  return sha256Hex(canonicalizeJson(payload));
}

export interface Ed25519KeyPairJwk {
  keyId: string;
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
}

export async function generateEd25519KeyPair(keyId: string): Promise<Ed25519KeyPairJwk> {
  const keyPair = (await crypto.subtle.generateKey(
    { name: 'Ed25519' },
    true,
    ['sign', 'verify']
  )) as CryptoKeyPair;

  const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  return { keyId, publicKeyJwk, privateKeyJwk };
}

export async function signCanonicalPayload(
  payload: unknown,
  privateKeyJwk: JsonWebKey
): Promise<{ canonicalHash: string; signature: string; algorithm: 'Ed25519' }> {
  const canonical = canonicalizeJson(payload);
  const canonicalHash = await sha256Hex(canonical);
  const privateKey = await crypto.subtle.importKey(
    'jwk',
    privateKeyJwk,
    { name: 'Ed25519' },
    false,
    ['sign']
  );
  const sigBuffer = await crypto.subtle.sign(
    'Ed25519',
    privateKey,
    new TextEncoder().encode(canonical)
  );
  return {
    canonicalHash,
    signature: toBase64Url(new Uint8Array(sigBuffer)),
    algorithm: 'Ed25519',
  };
}

export async function verifyCanonicalSignature(
  payload: unknown,
  signature: string,
  publicKeyJwk: JsonWebKey,
  expectedHash?: string
): Promise<{ valid: boolean; computedHash: string; reason?: string }> {
  const canonical = canonicalizeJson(payload);
  const computedHash = await sha256Hex(canonical);
  if (expectedHash && computedHash !== expectedHash) {
    return { valid: false, computedHash, reason: 'Document hash mismatch (tampered content)' };
  }
  try {
    const publicKey = await crypto.subtle.importKey(
      'jwk',
      publicKeyJwk,
      { name: 'Ed25519' },
      false,
      ['verify']
    );
    const sigBytes = fromBase64Url(signature);
    const valid = await crypto.subtle.verify(
      'Ed25519',
      publicKey,
      sigBytes as BufferSource,
      new TextEncoder().encode(canonical)
    );
    return { valid, computedHash, reason: valid ? undefined : 'Invalid Ed25519 signature' };
  } catch (err) {
    return {
      valid: false,
      computedHash,
      reason: err instanceof Error ? err.message : 'Verification error',
    };
  }
}
