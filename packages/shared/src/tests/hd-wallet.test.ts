/**
 * HD Wallet Derivation Tests
 *
 * Tests for address derivation, collision prevention, and validation
 */

import { describe, it, expect } from 'vitest';
import { deriveAddress, isValidXpub, batchDeriveAddresses } from '../hd-wallet';
import { isValidTronAddress } from '../tron-address';

// Test xpub (DO NOT USE IN PRODUCTION - this is a test key)
const TEST_XPUB =
  'xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8';

describe('HD Wallet Derivation', () => {
  describe('deriveAddress', () => {
    it('should derive a valid TRON address', () => {
      const result = deriveAddress(TEST_XPUB, 0, 0);

      expect(result.address).toBeDefined();
      expect(result.address.startsWith('T')).toBe(true);
      expect(result.address.length).toBe(34);
      expect(isValidTronAddress(result.address)).toBe(true);
    });

    it('should derive deterministic addresses', () => {
      const result1 = deriveAddress(TEST_XPUB, 0, 0);
      const result2 = deriveAddress(TEST_XPUB, 0, 0);

      expect(result1.address).toBe(result2.address);
      expect(result1.derivationPath).toBe(result2.derivationPath);
    });

    it('should derive different addresses for different indices', () => {
      const result1 = deriveAddress(TEST_XPUB, 0, 0);
      const result2 = deriveAddress(TEST_XPUB, 0, 1);
      const result3 = deriveAddress(TEST_XPUB, 1, 0);

      expect(result1.address).not.toBe(result2.address);
      expect(result1.address).not.toBe(result3.address);
      expect(result2.address).not.toBe(result3.address);
    });

    it('should include derivation path', () => {
      const result = deriveAddress(TEST_XPUB, 5, 10);

      expect(result.derivationPath).toBe('m/5/10');
    });

    it('should throw for invalid xpub', () => {
      expect(() => deriveAddress('invalid-xpub', 0, 0)).toThrow();
    });

    it('should throw for negative indices', () => {
      expect(() => deriveAddress(TEST_XPUB, -1, 0)).toThrow();
      expect(() => deriveAddress(TEST_XPUB, 0, -1)).toThrow();
    });

    it('should throw for non-integer indices', () => {
      expect(() => deriveAddress(TEST_XPUB, 1.5, 0)).toThrow();
      expect(() => deriveAddress(TEST_XPUB, 0, 1.5)).toThrow();
    });
  });

  describe('isValidXpub', () => {
    it('should return true for valid xpub', () => {
      expect(isValidXpub(TEST_XPUB)).toBe(true);
    });

    it('should return false for invalid xpub', () => {
      expect(isValidXpub('invalid')).toBe(false);
      expect(isValidXpub('')).toBe(false);
      expect(isValidXpub('xpub123')).toBe(false);
    });

    it('should return false for xprv (private key)', () => {
      // xprv keys should be rejected
      const xprv =
        'xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi';
      expect(isValidXpub(xprv)).toBe(false);
    });
  });

  describe('batchDeriveAddresses', () => {
    it('should derive multiple addresses', () => {
      const results = batchDeriveAddresses(TEST_XPUB, 0, 0, 5);

      expect(results.length).toBe(5);
      results.forEach((result, index) => {
        expect(result.invoiceIndex).toBe(index);
        expect(isValidTronAddress(result.address)).toBe(true);
      });
    });

    it('should derive unique addresses', () => {
      const results = batchDeriveAddresses(TEST_XPUB, 0, 0, 100);

      const addresses = new Set(results.map((r) => r.address));
      expect(addresses.size).toBe(100);
    });
  });

  describe('Address collision prevention', () => {
    it('should never generate duplicate addresses across merchants and invoices', () => {
      const addresses = new Set<string>();

      // Test 10 merchants x 100 invoices each = 1000 addresses
      for (let merchant = 0; merchant < 10; merchant++) {
        for (let invoice = 0; invoice < 100; invoice++) {
          const { address } = deriveAddress(TEST_XPUB, merchant, invoice);

          expect(addresses.has(address)).toBe(false);
          addresses.add(address);
        }
      }

      expect(addresses.size).toBe(1000);
    });
  });
});
