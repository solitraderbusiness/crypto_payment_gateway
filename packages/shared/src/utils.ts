/**
 * Utility Functions
 */

import * as crypto from 'crypto';
import { USDT_DECIMALS } from './constants';

/**
 * Generate a random URL-safe slug
 * @param length - Length of the slug (default: 12)
 * @returns Random alphanumeric string
 */
export function generateSlug(length: number = 12): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const randomBytes = crypto.randomBytes(length);
  let result = '';

  for (let i = 0; i < length; i++) {
    result += chars[randomBytes[i] % chars.length];
  }

  return result;
}

/**
 * Convert USDT amount from raw (chain) format to decimal
 * USDT has 6 decimal places
 *
 * @param rawAmount - Raw amount as string (e.g., "1000000" = 1 USDT)
 * @returns Decimal string (e.g., "1.000000")
 */
export function rawToUsdt(rawAmount: string | bigint): string {
  const raw = typeof rawAmount === 'string' ? BigInt(rawAmount) : rawAmount;
  const divisor = BigInt(10 ** USDT_DECIMALS);

  const wholePart = raw / divisor;
  const fractionalPart = raw % divisor;

  // Pad fractional part with leading zeros
  const fractionalStr = fractionalPart.toString().padStart(USDT_DECIMALS, '0');

  return `${wholePart}.${fractionalStr}`;
}

/**
 * Convert USDT decimal amount to raw (chain) format
 *
 * @param usdtAmount - Decimal amount as string (e.g., "1.5")
 * @returns Raw amount as string (e.g., "1500000")
 */
export function usdtToRaw(usdtAmount: string | number): string {
  const amountStr = typeof usdtAmount === 'number' ? usdtAmount.toString() : usdtAmount;

  // Split by decimal point
  const parts = amountStr.split('.');
  const wholePart = parts[0] || '0';
  let fractionalPart = parts[1] || '';

  // Pad or truncate fractional part to USDT_DECIMALS
  if (fractionalPart.length > USDT_DECIMALS) {
    fractionalPart = fractionalPart.slice(0, USDT_DECIMALS);
  } else {
    fractionalPart = fractionalPart.padEnd(USDT_DECIMALS, '0');
  }

  // Combine and convert to BigInt (removes leading zeros)
  const rawAmount = BigInt(wholePart + fractionalPart);

  return rawAmount.toString();
}

/**
 * Compare two USDT amounts
 *
 * @param a - First amount (decimal string)
 * @param b - Second amount (decimal string)
 * @returns -1 if a < b, 0 if a === b, 1 if a > b
 */
export function compareUsdtAmounts(a: string, b: string): -1 | 0 | 1 {
  const rawA = BigInt(usdtToRaw(a));
  const rawB = BigInt(usdtToRaw(b));

  if (rawA < rawB) return -1;
  if (rawA > rawB) return 1;
  return 0;
}

/**
 * Add two USDT amounts
 *
 * @param a - First amount (decimal string)
 * @param b - Second amount (decimal string)
 * @returns Sum as decimal string
 */
export function addUsdtAmounts(a: string, b: string): string {
  const rawA = BigInt(usdtToRaw(a));
  const rawB = BigInt(usdtToRaw(b));
  return rawToUsdt(rawA + rawB);
}

/**
 * Calculate the difference between two USDT amounts
 *
 * @param a - First amount (decimal string)
 * @param b - Second amount (decimal string)
 * @returns Difference as decimal string (a - b)
 */
export function subtractUsdtAmounts(a: string, b: string): string {
  const rawA = BigInt(usdtToRaw(a));
  const rawB = BigInt(usdtToRaw(b));

  if (rawA < rawB) {
    throw new Error('Subtraction would result in negative amount');
  }

  return rawToUsdt(rawA - rawB);
}

/**
 * Sleep for specified milliseconds
 *
 * @param ms - Milliseconds to sleep
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry a function with exponential backoff
 *
 * @param fn - Function to retry
 * @param maxRetries - Maximum number of retries
 * @param baseDelayMs - Base delay in milliseconds
 * @param maxDelayMs - Maximum delay in milliseconds
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelayMs: number = 1000,
  maxDelayMs: number = 30000
): Promise<T> {
  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      if (attempt < maxRetries) {
        const delay = Math.min(baseDelayMs * Math.pow(2, attempt), maxDelayMs);
        await sleep(delay);
      }
    }
  }

  throw lastError;
}

/**
 * Format date for display
 */
export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toISOString();
}

/**
 * Validate email format
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Sanitize string for safe logging (mask sensitive data)
 */
export function maskSensitiveData(data: string, visibleChars: number = 4): string {
  if (data.length <= visibleChars * 2) {
    return '*'.repeat(data.length);
  }

  const start = data.slice(0, visibleChars);
  const end = data.slice(-visibleChars);
  const masked = '*'.repeat(data.length - visibleChars * 2);

  return `${start}${masked}${end}`;
}

/**
 * Parse boolean from environment variable
 */
export function parseBoolEnv(value: string | undefined, defaultValue: boolean = false): boolean {
  if (!value) return defaultValue;
  return value.toLowerCase() === 'true' || value === '1';
}

/**
 * Parse integer from environment variable
 */
export function parseIntEnv(value: string | undefined, defaultValue: number): number {
  if (!value) return defaultValue;
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}
