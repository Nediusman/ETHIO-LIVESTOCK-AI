import { describe, expect, it } from 'vitest';
import {
  canonicalizeJson,
  generateEd25519KeyPair,
  signCanonicalPayload,
  verifyCanonicalSignature,
} from '@ethio/crypto';

describe('Credit Passport Ed25519 Cryptography', () => {
  it('produces identical canonical JSON regardless of object key order', () => {
    const a = { b: 2, a: 1, nested: { z: true, y: false } };
    const b = { nested: { y: false, z: true }, a: 1, b: 2 };
    expect(canonicalizeJson(a)).toBe(canonicalizeJson(b));
  });

  it('signs and verifies a Credit Passport payload and detects tampering', async () => {
    const keys = await generateEd25519KeyPair('test-key-1');
    const payload = {
      passportCode: 'ELP-2026-TEST01',
      farmerName: 'Abebe Bikila',
      financialSummaryEtb: { totalIncome: 45000, totalExpenses: 12000 },
    };

    const signed = await signCanonicalPayload(payload, keys.privateKeyJwk);
    const ok = await verifyCanonicalSignature(
      payload,
      signed.signature,
      keys.publicKeyJwk,
      signed.canonicalHash
    );
    expect(ok.valid).toBe(true);

    // Tamper with financial summary
    const tampered = {
      ...payload,
      financialSummaryEtb: { totalIncome: 999999, totalExpenses: 12000 },
    };
    const fail = await verifyCanonicalSignature(
      tampered,
      signed.signature,
      keys.publicKeyJwk,
      signed.canonicalHash
    );
    expect(fail.valid).toBe(false);
    expect(fail.reason).toContain('mismatch');
  });
});
