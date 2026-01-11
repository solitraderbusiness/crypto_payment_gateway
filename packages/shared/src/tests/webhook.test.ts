/**
 * Webhook Signature Tests
 *
 * Tests for webhook signing and verification
 */

import { describe, it, expect } from 'vitest';
import {
  generateWebhookSignature,
  verifyWebhookSignature,
  generateWebhookSecret,
  generateEventId,
} from '../webhook';

describe('Webhook Signatures', () => {
  const testSecret = generateWebhookSecret();
  const testPayload = {
    event_type: 'invoice.paid',
    invoice_id: 'test-123',
    amount: '100.00',
  };

  describe('generateWebhookSignature', () => {
    it('should generate signature with all required fields', () => {
      const result = generateWebhookSignature(testPayload, testSecret, 'event-123');

      expect(result.signature).toBeDefined();
      expect(result.signature.length).toBe(64); // SHA256 hex
      expect(result.timestamp).toBeDefined();
      expect(result.eventId).toBe('event-123');
    });

    it('should generate different signatures for different payloads', () => {
      const sig1 = generateWebhookSignature(testPayload, testSecret, 'e1');
      const sig2 = generateWebhookSignature({ different: 'payload' }, testSecret, 'e2');

      expect(sig1.signature).not.toBe(sig2.signature);
    });

    it('should generate different signatures for different secrets', () => {
      const secret1 = generateWebhookSecret();
      const secret2 = generateWebhookSecret();

      const sig1 = generateWebhookSignature(testPayload, secret1, 'e1');
      const sig2 = generateWebhookSignature(testPayload, secret2, 'e2');

      expect(sig1.signature).not.toBe(sig2.signature);
    });

    it('should generate different signatures for different timestamps', () => {
      const sig1 = generateWebhookSignature(testPayload, testSecret, 'e1', 1000);
      const sig2 = generateWebhookSignature(testPayload, testSecret, 'e1', 2000);

      expect(sig1.signature).not.toBe(sig2.signature);
    });

    it('should be deterministic for same inputs', () => {
      const timestamp = Math.floor(Date.now() / 1000);
      const sig1 = generateWebhookSignature(testPayload, testSecret, 'e1', timestamp);
      const sig2 = generateWebhookSignature(testPayload, testSecret, 'e1', timestamp);

      expect(sig1.signature).toBe(sig2.signature);
    });
  });

  describe('verifyWebhookSignature', () => {
    it('should verify valid signature', () => {
      const { signature, timestamp } = generateWebhookSignature(
        testPayload,
        testSecret,
        'e1'
      );

      const result = verifyWebhookSignature(testPayload, signature, timestamp, testSecret);

      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should reject invalid signature', () => {
      const { timestamp } = generateWebhookSignature(testPayload, testSecret, 'e1');

      const result = verifyWebhookSignature(
        testPayload,
        'invalid-signature-hex'.padEnd(64, '0'),
        timestamp,
        testSecret
      );

      expect(result.valid).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should reject signature with wrong secret', () => {
      const { signature, timestamp } = generateWebhookSignature(
        testPayload,
        testSecret,
        'e1'
      );

      const wrongSecret = generateWebhookSecret();
      const result = verifyWebhookSignature(testPayload, signature, timestamp, wrongSecret);

      expect(result.valid).toBe(false);
    });

    it('should reject signature with modified payload', () => {
      const { signature, timestamp } = generateWebhookSignature(
        testPayload,
        testSecret,
        'e1'
      );

      const modifiedPayload = { ...testPayload, amount: '999.00' };
      const result = verifyWebhookSignature(
        modifiedPayload,
        signature,
        timestamp,
        testSecret
      );

      expect(result.valid).toBe(false);
    });

    it('should reject old timestamp (replay protection)', () => {
      const oldTimestamp = Math.floor(Date.now() / 1000) - 600; // 10 minutes ago
      const { signature } = generateWebhookSignature(
        testPayload,
        testSecret,
        'e1',
        oldTimestamp
      );

      const result = verifyWebhookSignature(testPayload, signature, oldTimestamp, testSecret);

      expect(result.valid).toBe(false);
      expect(result.error).toContain('Timestamp');
    });

    it('should reject future timestamp', () => {
      const futureTimestamp = Math.floor(Date.now() / 1000) + 600; // 10 minutes ahead
      const { signature } = generateWebhookSignature(
        testPayload,
        testSecret,
        'e1',
        futureTimestamp
      );

      const result = verifyWebhookSignature(
        testPayload,
        signature,
        futureTimestamp,
        testSecret
      );

      expect(result.valid).toBe(false);
    });

    it('should accept timestamp within tolerance', () => {
      const recentTimestamp = Math.floor(Date.now() / 1000) - 60; // 1 minute ago
      const { signature } = generateWebhookSignature(
        testPayload,
        testSecret,
        'e1',
        recentTimestamp
      );

      const result = verifyWebhookSignature(
        testPayload,
        signature,
        recentTimestamp,
        testSecret
      );

      expect(result.valid).toBe(true);
    });
  });

  describe('generateWebhookSecret', () => {
    it('should generate 32-byte hex string', () => {
      const secret = generateWebhookSecret();

      expect(secret.length).toBe(64); // 32 bytes = 64 hex chars
      expect(/^[a-f0-9]+$/i.test(secret)).toBe(true);
    });

    it('should generate unique secrets', () => {
      const secrets = new Set<string>();

      for (let i = 0; i < 100; i++) {
        const secret = generateWebhookSecret();
        expect(secrets.has(secret)).toBe(false);
        secrets.add(secret);
      }
    });
  });

  describe('generateEventId', () => {
    it('should generate valid UUID', () => {
      const eventId = generateEventId();

      // UUID v4 format
      expect(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          eventId
        )
      ).toBe(true);
    });

    it('should generate unique event IDs', () => {
      const ids = new Set<string>();

      for (let i = 0; i < 100; i++) {
        const id = generateEventId();
        expect(ids.has(id)).toBe(false);
        ids.add(id);
      }
    });
  });
});
