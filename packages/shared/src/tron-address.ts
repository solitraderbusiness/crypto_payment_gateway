/**
 * TRON Address Derivation from Extended Public Key (xpub)
 *
 * SECURITY: This module ONLY handles public key derivation.
 * Private keys are NEVER processed or stored.
 *
 * Derivation path: m/44'/195'/{merchantIndex}'/0/{invoiceIndex}
 * - 44' = BIP44 purpose
 * - 195' = TRON coin type
 * - {merchantIndex}' = Hardened merchant account
 * - 0 = External chain (receiving addresses)
 * - {invoiceIndex} = Address index for invoice
 *
 * Note: Since hardened derivation requires private key, we use a modified approach:
 * - The xpub is derived at m/44'/195'/{merchantIndex}'/0 level offline
 * - Online, we only derive non-hardened: xpub/{invoiceIndex}
 */

import { keccak256 } from 'ethers';
import bs58check from 'bs58check';

// TRON uses the same curve as Bitcoin/Ethereum (secp256k1)
// TRON address prefix byte
const TRON_ADDRESS_PREFIX = 0x41;

/**
 * Convert a public key to TRON address
 * @param publicKey - Uncompressed public key (65 bytes starting with 0x04) or compressed (33 bytes)
 * @returns TRON address in base58check format (starts with 'T')
 */
export function publicKeyToTronAddress(publicKey: Buffer): string {
  let pubKeyBytes: Buffer;

  if (publicKey.length === 65 && publicKey[0] === 0x04) {
    // Uncompressed public key - take the X and Y coordinates (remove 0x04 prefix)
    pubKeyBytes = publicKey.slice(1);
  } else if (publicKey.length === 64) {
    // Already stripped of 0x04 prefix
    pubKeyBytes = publicKey;
  } else if (publicKey.length === 33) {
    // Compressed public key - need to decompress
    pubKeyBytes = decompressPublicKey(publicKey);
  } else {
    throw new Error(`Invalid public key length: ${publicKey.length}`);
  }

  // Keccak256 hash of the public key (X || Y coordinates)
  const hash = keccak256(pubKeyBytes);

  // Take the last 20 bytes of the hash
  const addressBytes = Buffer.from(hash.slice(-40), 'hex');

  // Add TRON prefix (0x41)
  const addressWithPrefix = Buffer.concat([
    Buffer.from([TRON_ADDRESS_PREFIX]),
    addressBytes,
  ]);

  // Base58Check encode
  return bs58check.encode(addressWithPrefix);
}

/**
 * Decompress a compressed public key
 * For secp256k1 curve: y² = x³ + 7 (mod p)
 */
function decompressPublicKey(compressed: Buffer): Buffer {
  if (compressed.length !== 33) {
    throw new Error('Invalid compressed public key length');
  }

  const prefix = compressed[0];
  const x = BigInt('0x' + compressed.slice(1).toString('hex'));

  // secp256k1 curve parameters
  const p = BigInt('0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2F');
  const a = BigInt(0);
  const b = BigInt(7);

  // Calculate y² = x³ + ax + b (mod p)
  const ySquared = (modPow(x, 3n, p) + a * x + b) % p;

  // Calculate y = sqrt(y²) mod p using Tonelli-Shanks (simplified for p ≡ 3 mod 4)
  let y = modPow(ySquared, (p + 1n) / 4n, p);

  // Choose correct y based on prefix (02 = even y, 03 = odd y)
  const isYOdd = y % 2n === 1n;
  const shouldBeOdd = prefix === 0x03;

  if (isYOdd !== shouldBeOdd) {
    y = p - y;
  }

  // Convert to buffers and concatenate
  const xBuf = Buffer.from(x.toString(16).padStart(64, '0'), 'hex');
  const yBuf = Buffer.from(y.toString(16).padStart(64, '0'), 'hex');

  return Buffer.concat([xBuf, yBuf]);
}

/**
 * Modular exponentiation: base^exp mod mod
 */
function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n;
  base = base % mod;

  while (exp > 0n) {
    if (exp % 2n === 1n) {
      result = (result * base) % mod;
    }
    exp = exp / 2n;
    base = (base * base) % mod;
  }

  return result;
}

/**
 * Validate TRON address format
 * @param address - TRON address to validate
 * @returns true if valid
 */
export function isValidTronAddress(address: string): boolean {
  if (!address || typeof address !== 'string') {
    return false;
  }

  // TRON addresses start with 'T' and are 34 characters
  if (!address.startsWith('T') || address.length !== 34) {
    return false;
  }

  try {
    const decoded = bs58check.decode(address);
    // First byte should be 0x41 for mainnet TRON
    return decoded[0] === TRON_ADDRESS_PREFIX && decoded.length === 21;
  } catch {
    return false;
  }
}

/**
 * Convert hex address to base58check TRON address
 * @param hexAddress - Address in hex format (with or without 0x prefix, with or without 41 prefix)
 * @returns TRON address in base58check format
 */
export function hexToTronAddress(hexAddress: string): string {
  // Remove 0x prefix if present
  let hex = hexAddress.toLowerCase().replace(/^0x/, '');

  // Add 41 prefix if not present (and length is 40)
  if (hex.length === 40) {
    hex = '41' + hex;
  }

  if (hex.length !== 42) {
    throw new Error('Invalid hex address length');
  }

  const addressBytes = Buffer.from(hex, 'hex');
  return bs58check.encode(addressBytes);
}

/**
 * Convert base58check TRON address to hex format
 * @param address - TRON address in base58check format
 * @returns Address in hex format (with 41 prefix)
 */
export function tronAddressToHex(address: string): string {
  const decoded = bs58check.decode(address);
  return decoded.toString('hex');
}

// Re-export for convenience
export { bs58check };
