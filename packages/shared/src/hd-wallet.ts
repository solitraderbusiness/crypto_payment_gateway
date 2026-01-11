/**
 * HD Wallet Derivation (Watch-Only Mode)
 *
 * SECURITY CRITICAL:
 * - This module ONLY uses extended public keys (xpub)
 * - Private keys are NEVER processed, stored, or transmitted
 * - Address derivation is deterministic and reproducible
 *
 * Derivation Strategy:
 * - Master xpub is derived offline at: m/44'/195'/0'/0 (hardened path)
 * - Online derivation: xpub / {merchantIndex} / {invoiceIndex}
 * - This gives unique address per invoice while avoiding collisions
 */

import BIP32Factory, { BIP32Interface } from 'bip32';
import * as ecc from 'tiny-secp256k1';
import { publicKeyToTronAddress } from './tron-address';

// Initialize BIP32 with secp256k1 implementation
const bip32 = BIP32Factory(ecc);

/**
 * Derive a TRON address from xpub for a specific merchant and invoice
 *
 * @param xpub - Extended public key (starts with 'xpub')
 * @param merchantIndex - Merchant's unique index (0-based)
 * @param invoiceIndex - Invoice's unique index within merchant (0-based)
 * @returns Object with derived TRON address and derivation path
 */
export function deriveAddress(
  xpub: string,
  merchantIndex: number,
  invoiceIndex: number
): { address: string; derivationPath: string; publicKey: string } {
  // Validate inputs
  if (!xpub || typeof xpub !== 'string') {
    throw new Error('Invalid xpub: must be a non-empty string');
  }

  if (!Number.isInteger(merchantIndex) || merchantIndex < 0 || merchantIndex > 2147483647) {
    throw new Error('Invalid merchantIndex: must be a non-negative integer');
  }

  if (!Number.isInteger(invoiceIndex) || invoiceIndex < 0 || invoiceIndex > 2147483647) {
    throw new Error('Invalid invoiceIndex: must be a non-negative integer');
  }

  try {
    // Parse the xpub
    const node = bip32.fromBase58(xpub);

    // Derive: xpub / merchantIndex / invoiceIndex
    // Both are non-hardened since we only have xpub
    const derived = node.derive(merchantIndex).derive(invoiceIndex);

    // Get the public key
    const publicKey = derived.publicKey;

    // Convert to TRON address
    const address = publicKeyToTronAddress(publicKey);

    // Build derivation path (relative to xpub)
    const derivationPath = `m/${merchantIndex}/${invoiceIndex}`;

    return {
      address,
      derivationPath,
      publicKey: publicKey.toString('hex'),
    };
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Address derivation failed: ${error.message}`);
    }
    throw new Error('Address derivation failed: Unknown error');
  }
}

/**
 * Validate an xpub format
 *
 * @param xpub - Extended public key to validate
 * @returns true if valid xpub format
 */
export function isValidXpub(xpub: string): boolean {
  if (!xpub || typeof xpub !== 'string') {
    return false;
  }

  // xpub for Bitcoin mainnet starts with 'xpub'
  // We also accept 'tpub' for testnet
  if (!xpub.startsWith('xpub') && !xpub.startsWith('tpub')) {
    return false;
  }

  try {
    const node = bip32.fromBase58(xpub);
    // Ensure it's a public key node (no private key)
    return node.publicKey !== undefined && node.privateKey === undefined;
  } catch {
    return false;
  }
}

/**
 * Get the public key at a specific derivation path from xpub
 *
 * @param xpub - Extended public key
 * @param path - Derivation path (e.g., "0/0" for first address)
 * @returns Public key as hex string
 */
export function getPublicKeyAtPath(xpub: string, path: string): string {
  const node = bip32.fromBase58(xpub);

  // Parse and apply path
  const segments = path.split('/').filter((s) => s !== 'm' && s !== '');

  let derived: BIP32Interface = node;
  for (const segment of segments) {
    const index = parseInt(segment.replace("'", ''), 10);
    if (isNaN(index)) {
      throw new Error(`Invalid path segment: ${segment}`);
    }
    // Hardened derivation not supported with xpub
    if (segment.includes("'")) {
      throw new Error('Hardened derivation not supported with xpub');
    }
    derived = derived.derive(index);
  }

  return derived.publicKey.toString('hex');
}

/**
 * Batch derive multiple addresses
 *
 * @param xpub - Extended public key
 * @param merchantIndex - Merchant's unique index
 * @param startIndex - Starting invoice index
 * @param count - Number of addresses to derive
 * @returns Array of derived addresses with their info
 */
export function batchDeriveAddresses(
  xpub: string,
  merchantIndex: number,
  startIndex: number,
  count: number
): Array<{ address: string; derivationPath: string; invoiceIndex: number }> {
  const results: Array<{ address: string; derivationPath: string; invoiceIndex: number }> = [];

  for (let i = 0; i < count; i++) {
    const invoiceIndex = startIndex + i;
    const { address, derivationPath } = deriveAddress(xpub, merchantIndex, invoiceIndex);
    results.push({ address, derivationPath, invoiceIndex });
  }

  return results;
}

// Export BIP32 factory for advanced use cases
export { bip32, ecc };
