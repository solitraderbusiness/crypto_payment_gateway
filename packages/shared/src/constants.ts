/**
 * Shared Constants
 */

// USDT TRC20 Contract Address (Mainnet)
export const USDT_CONTRACT_ADDRESS = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';

// USDT TRC20 Contract Address (Shasta Testnet) - for testing
export const USDT_CONTRACT_ADDRESS_TESTNET = 'TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs';

// USDT uses 6 decimal places
export const USDT_DECIMALS = 6;

// TRC20 Transfer event signature
export const TRC20_TRANSFER_EVENT_SIGNATURE = 'Transfer(address,address,uint256)';

// TRON coin type for BIP44
export const TRON_COIN_TYPE = 195;

// Default invoice expiry in minutes
export const DEFAULT_INVOICE_EXPIRY_MINUTES = 30;

// Minimum confirmations required (TRON is fast, 1 is often enough for small amounts)
export const MIN_CONFIRMATIONS = 1;

// Chain polling interval in milliseconds
export const CHAIN_POLL_INTERVAL_MS = 15000; // 15 seconds

// Webhook retry delays in seconds
export const WEBHOOK_RETRY_DELAYS = [60, 300, 900, 3600, 7200, 14400, 28800, 57600, 86400];

// Maximum webhook delivery attempts
export const WEBHOOK_MAX_ATTEMPTS = 10;

// Invoice statuses
export const INVOICE_STATUS = {
  PENDING: 'PENDING',
  PARTIAL: 'PARTIAL',
  PAID: 'PAID',
  EXPIRED: 'EXPIRED',
  CANCELLED: 'CANCELLED',
} as const;

// Webhook event types
export const WEBHOOK_EVENT_TYPES = {
  INVOICE_PAID: 'invoice.paid',
  INVOICE_EXPIRED: 'invoice.expired',
  INVOICE_PARTIAL: 'invoice.partial',
  PAYMENT_RECEIVED: 'payment.received',
} as const;

// TronGrid API endpoints
export const TRONGRID_API = {
  MAINNET: 'https://api.trongrid.io',
  SHASTA: 'https://api.shasta.trongrid.io',
  NILE: 'https://nile.trongrid.io',
} as const;

// Rate limiting defaults
export const RATE_LIMIT = {
  WINDOW_MS: 60000, // 1 minute
  MAX_REQUESTS: 30, // 30 requests per minute
} as const;
