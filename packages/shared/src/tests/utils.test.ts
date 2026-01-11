/**
 * Utility Functions Tests
 */

import { describe, it, expect } from 'vitest';
import {
  rawToUsdt,
  usdtToRaw,
  compareUsdtAmounts,
  addUsdtAmounts,
  generateSlug,
  isValidEmail,
} from '../utils';

describe('USDT Amount Utilities', () => {
  describe('rawToUsdt', () => {
    it('should convert raw amount to USDT', () => {
      expect(rawToUsdt('1000000')).toBe('1.000000');
      expect(rawToUsdt('10000000')).toBe('10.000000');
      expect(rawToUsdt('1500000')).toBe('1.500000');
      expect(rawToUsdt('123456')).toBe('0.123456');
      expect(rawToUsdt('1')).toBe('0.000001');
      expect(rawToUsdt('0')).toBe('0.000000');
    });

    it('should handle large amounts', () => {
      expect(rawToUsdt('1000000000000')).toBe('1000000.000000');
    });

    it('should work with BigInt input', () => {
      expect(rawToUsdt(BigInt('1000000'))).toBe('1.000000');
    });
  });

  describe('usdtToRaw', () => {
    it('should convert USDT to raw amount', () => {
      expect(usdtToRaw('1')).toBe('1000000');
      expect(usdtToRaw('10')).toBe('10000000');
      expect(usdtToRaw('1.5')).toBe('1500000');
      expect(usdtToRaw('0.123456')).toBe('123456');
      expect(usdtToRaw('0.000001')).toBe('1');
      expect(usdtToRaw('0')).toBe('0');
    });

    it('should truncate excess decimals', () => {
      expect(usdtToRaw('1.1234567')).toBe('1123456');
    });

    it('should work with number input', () => {
      expect(usdtToRaw(1.5)).toBe('1500000');
    });
  });

  describe('compareUsdtAmounts', () => {
    it('should compare amounts correctly', () => {
      expect(compareUsdtAmounts('1.0', '1.0')).toBe(0);
      expect(compareUsdtAmounts('2.0', '1.0')).toBe(1);
      expect(compareUsdtAmounts('1.0', '2.0')).toBe(-1);
    });

    it('should handle decimal comparisons', () => {
      expect(compareUsdtAmounts('1.000001', '1.0')).toBe(1);
      expect(compareUsdtAmounts('0.999999', '1.0')).toBe(-1);
    });
  });

  describe('addUsdtAmounts', () => {
    it('should add amounts correctly', () => {
      expect(addUsdtAmounts('1.0', '2.0')).toBe('3.000000');
      expect(addUsdtAmounts('0.1', '0.2')).toBe('0.300000');
      expect(addUsdtAmounts('0.000001', '0.000001')).toBe('0.000002');
    });

    it('should handle large sums', () => {
      expect(addUsdtAmounts('999999.999999', '0.000001')).toBe('1000000.000000');
    });
  });
});

describe('Utility Functions', () => {
  describe('generateSlug', () => {
    it('should generate slug of specified length', () => {
      expect(generateSlug(8).length).toBe(8);
      expect(generateSlug(12).length).toBe(12);
      expect(generateSlug(16).length).toBe(16);
    });

    it('should generate alphanumeric slugs', () => {
      const slug = generateSlug(100);
      expect(/^[a-zA-Z0-9]+$/.test(slug)).toBe(true);
    });

    it('should generate unique slugs', () => {
      const slugs = new Set<string>();
      for (let i = 0; i < 100; i++) {
        const slug = generateSlug(12);
        expect(slugs.has(slug)).toBe(false);
        slugs.add(slug);
      }
    });
  });

  describe('isValidEmail', () => {
    it('should validate correct emails', () => {
      expect(isValidEmail('test@example.com')).toBe(true);
      expect(isValidEmail('user.name@domain.org')).toBe(true);
      expect(isValidEmail('user+tag@example.com')).toBe(true);
    });

    it('should reject invalid emails', () => {
      expect(isValidEmail('')).toBe(false);
      expect(isValidEmail('invalid')).toBe(false);
      expect(isValidEmail('missing@domain')).toBe(false);
      expect(isValidEmail('@nodomain.com')).toBe(false);
      expect(isValidEmail('spaces in@email.com')).toBe(false);
    });
  });
});
