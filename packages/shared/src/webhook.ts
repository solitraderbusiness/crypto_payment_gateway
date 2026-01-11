/**
 * Webhook Signature Utilities
 *
 * Security:
 * - HMAC-SHA256 signing of webhook payloads
 * - Timestamp-based replay protection
 * - Constant-time signature comparison
 */

import * as crypto from 'crypto';

/**
 * Maximum age of webhook timestamp (5 minutes)
 * Webhooks older than this are rejected to prevent replay attacks
 */
export const WEBHOOK_TIMESTAMP_TOLERANCE_MS = 5 * 60 * 1000;

/**
 * Generate webhook signature headers
 *
 * @param payload - JSON payload to sign
 * @param secret - Webhook secret (hex string)
 * @param eventId - Unique event ID
 * @param timestamp - Unix timestamp in seconds (optional, defaults to now)
 * @returns Object with signature headers
 */
export function generateWebhookSignature(
  payload: string | object,
  secret: string,
  eventId: string,
  timestamp?: number
): { signature: string; timestamp: number; eventId: string } {
  const ts = timestamp || Math.floor(Date.now() / 1000);
  const payloadString = typeof payload === 'string' ? payload : JSON.stringify(payload);

  // Create signature message: timestamp.payload
  const signatureMessage = `${ts}.${payloadString}`;

  // HMAC-SHA256
  const signature = crypto
    .createHmac('sha256', Buffer.from(secret, 'hex'))
    .update(signatureMessage)
    .digest('hex');

  return {
    signature,
    timestamp: ts,
    eventId,
  };
}

/**
 * Verify webhook signature
 *
 * @param payload - Received payload (string or object)
 * @param signature - Received signature from X-Signature header
 * @param timestamp - Received timestamp from X-Timestamp header
 * @param secret - Webhook secret (hex string)
 * @param toleranceMs - Timestamp tolerance in milliseconds (default: 5 minutes)
 * @returns true if signature is valid and timestamp is within tolerance
 */
export function verifyWebhookSignature(
  payload: string | object,
  signature: string,
  timestamp: number,
  secret: string,
  toleranceMs: number = WEBHOOK_TIMESTAMP_TOLERANCE_MS
): { valid: boolean; error?: string } {
  // Check timestamp is within tolerance
  const now = Math.floor(Date.now() / 1000);
  const timeDiff = Math.abs(now - timestamp);

  if (timeDiff > toleranceMs / 1000) {
    return {
      valid: false,
      error: `Timestamp too old or in future: ${timeDiff}s difference`,
    };
  }

  const payloadString = typeof payload === 'string' ? payload : JSON.stringify(payload);

  // Recreate the signature message
  const signatureMessage = `${timestamp}.${payloadString}`;

  // Calculate expected signature
  const expectedSignature = crypto
    .createHmac('sha256', Buffer.from(secret, 'hex'))
    .update(signatureMessage)
    .digest('hex');

  // Constant-time comparison to prevent timing attacks
  const sigBuffer = Buffer.from(signature, 'hex');
  const expectedBuffer = Buffer.from(expectedSignature, 'hex');

  if (sigBuffer.length !== expectedBuffer.length) {
    return { valid: false, error: 'Invalid signature length' };
  }

  const isValid = crypto.timingSafeEqual(sigBuffer, expectedBuffer);

  if (!isValid) {
    return { valid: false, error: 'Signature mismatch' };
  }

  return { valid: true };
}

/**
 * Generate a random webhook secret
 *
 * @returns 32-byte hex string (64 characters)
 */
export function generateWebhookSecret(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Generate a unique event ID
 *
 * @returns UUID v4 string
 */
export function generateEventId(): string {
  return crypto.randomUUID();
}

/**
 * Build webhook payload for invoice events
 */
export interface WebhookPayload {
  event_id: string;
  event_type: string;
  created_at: string;
  data: {
    invoice: {
      id: string;
      merchant_id: string;
      product_id: string | null;
      amount_usdt: string;
      currency: string;
      chain: string;
      deposit_address: string;
      status: string;
      paid_amount: string;
      expires_at: string;
      paid_at: string | null;
      created_at: string;
    };
    payment?: {
      id: string;
      txid: string;
      from_address: string;
      to_address: string;
      amount_usdt: string;
      block_time: string;
    };
  };
}

/**
 * Create a standardized webhook payload
 */
export function createWebhookPayload(
  eventType: string,
  invoice: any,
  payment?: any
): WebhookPayload {
  const payload: WebhookPayload = {
    event_id: generateEventId(),
    event_type: eventType,
    created_at: new Date().toISOString(),
    data: {
      invoice: {
        id: invoice.id,
        merchant_id: invoice.merchantId,
        product_id: invoice.productId,
        amount_usdt: invoice.amountUsdt.toString(),
        currency: invoice.currency,
        chain: invoice.chain,
        deposit_address: invoice.depositAddress,
        status: invoice.status,
        paid_amount: invoice.paidAmount.toString(),
        expires_at: invoice.expiresAt.toISOString(),
        paid_at: invoice.paidAt?.toISOString() || null,
        created_at: invoice.createdAt.toISOString(),
      },
    },
  };

  if (payment) {
    payload.data.payment = {
      id: payment.id,
      txid: payment.txid,
      from_address: payment.fromAddress,
      to_address: payment.toAddress,
      amount_usdt: payment.amountUsdt.toString(),
      block_time: payment.blockTime.toISOString(),
    };
  }

  return payload;
}
