/**
 * Shared Package - Common utilities and types
 *
 * SECURITY NOTE: This package contains only public-key operations.
 * Private keys are NEVER processed in any of these utilities.
 */

// HD Wallet (xpub-only derivation)
export {
  deriveAddress,
  isValidXpub,
  getPublicKeyAtPath,
  batchDeriveAddresses,
} from './hd-wallet';

// TRON Address utilities
export {
  publicKeyToTronAddress,
  isValidTronAddress,
  hexToTronAddress,
  tronAddressToHex,
} from './tron-address';

// Webhook signature utilities
export {
  generateWebhookSignature,
  verifyWebhookSignature,
  generateWebhookSecret,
  generateEventId,
  createWebhookPayload,
  WEBHOOK_TIMESTAMP_TOLERANCE_MS,
  type WebhookPayload,
} from './webhook';

// Constants
export * from './constants';

// Utility functions
export * from './utils';
