#!/usr/bin/env node

/**
 * OFFLINE XPUB GENERATION SCRIPT
 *
 * ⚠️  SECURITY CRITICAL - RUN THIS SCRIPT OFFLINE ⚠️
 *
 * This script generates:
 * 1. A BIP39 mnemonic seed phrase (24 words)
 * 2. The corresponding extended public key (xpub)
 *
 * IMPORTANT:
 * - Run this script on an air-gapped (offline) machine
 * - NEVER share or store the seed phrase digitally
 * - Write down the seed phrase on paper and store securely
 * - Only the xpub should be entered into the server's .env file
 * - The seed phrase is your ONLY way to access funds sent to derived addresses
 *
 * Derivation Path: m/44'/195'/0'/0
 * - 44' = BIP44 purpose
 * - 195' = TRON coin type
 * - 0' = Account 0 (hardened)
 * - 0 = External chain (receiving addresses)
 *
 * The server then derives: xpub/{merchantIndex}/{invoiceIndex}
 */

const crypto = require('crypto');

// Check if running with required dependencies
let bip39, bip32, ecc;

try {
  bip39 = require('bip39');
  const BIP32Factory = require('bip32').default;
  ecc = require('tiny-secp256k1');
  bip32 = BIP32Factory(ecc);
} catch (e) {
  console.error('\n❌ Missing dependencies. Please run:\n');
  console.error('   npm install bip39 bip32 tiny-secp256k1\n');
  console.error('Or run from the project root:\n');
  console.error('   npm install && npm run generate:xpub\n');
  process.exit(1);
}

// ANSI color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function printBanner() {
  console.log(`
${colors.cyan}╔══════════════════════════════════════════════════════════════════╗
║                                                                  ║
║   ${colors.bright}TRON HD WALLET - XPUB GENERATOR${colors.reset}${colors.cyan}                               ║
║                                                                  ║
║   ${colors.yellow}⚠️  RUN THIS SCRIPT OFFLINE FOR MAXIMUM SECURITY ⚠️${colors.cyan}             ║
║                                                                  ║
╚══════════════════════════════════════════════════════════════════╝${colors.reset}
`);
}

function printSecurityWarnings() {
  console.log(`${colors.red}${colors.bright}SECURITY WARNINGS:${colors.reset}`);
  console.log(`${colors.yellow}
1. This script should be run on an air-gapped (offline) computer
2. NEVER store the seed phrase digitally (no photos, no cloud, no email)
3. Write down the seed phrase on paper and store in a secure location
4. Consider using a metal backup for fire/water resistance
5. The seed phrase is the ONLY way to recover funds - if lost, funds are GONE
6. Only the xpub (extended public key) should be entered into the server
7. Clear your terminal history after running this script
${colors.reset}`);
}

function generateWallet() {
  // Generate 256 bits of entropy for a 24-word mnemonic
  const entropy = crypto.randomBytes(32);
  const mnemonic = bip39.entropyToMnemonic(entropy);

  // Derive seed from mnemonic (no passphrase for simplicity)
  const seed = bip39.mnemonicToSeedSync(mnemonic);

  // Create master node
  const root = bip32.fromSeed(seed);

  // Derive to m/44'/195'/0'/0 (TRON BIP44 path)
  // 44' = purpose (BIP44)
  // 195' = TRON coin type
  // 0' = account 0
  // 0 = external chain (receiving)
  const derivationPath = "m/44'/195'/0'/0";
  const derived = root.derivePath(derivationPath);

  // Get the xpub (neutered = public key only)
  const xpub = derived.neutered().toBase58();

  // Generate first few addresses for verification
  const addresses = [];
  for (let i = 0; i < 3; i++) {
    const child = derived.derive(0).derive(i);
    const pubKey = child.publicKey;

    // Convert to TRON address
    const address = publicKeyToTronAddress(pubKey);
    addresses.push({ index: i, address, path: `${derivationPath}/0/${i}` });
  }

  return { mnemonic, xpub, derivationPath, addresses };
}

/**
 * Convert public key to TRON address
 */
function publicKeyToTronAddress(publicKey) {
  const { keccak256 } = require('ethers');
  const bs58check = require('bs58check');

  let pubKeyBytes;

  if (publicKey.length === 33) {
    // Compressed - decompress it
    pubKeyBytes = decompressPublicKey(publicKey);
  } else if (publicKey.length === 65 && publicKey[0] === 0x04) {
    pubKeyBytes = publicKey.slice(1);
  } else {
    pubKeyBytes = publicKey;
  }

  // Keccak256 hash
  const hash = keccak256(pubKeyBytes);

  // Take last 20 bytes
  const addressBytes = Buffer.from(hash.slice(-40), 'hex');

  // Add TRON prefix (0x41)
  const addressWithPrefix = Buffer.concat([Buffer.from([0x41]), addressBytes]);

  return bs58check.encode(addressWithPrefix);
}

/**
 * Decompress a compressed public key
 */
function decompressPublicKey(compressed) {
  const prefix = compressed[0];
  const x = BigInt('0x' + compressed.slice(1).toString('hex'));

  const p = BigInt('0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2F');
  const b = BigInt(7);

  const ySquared = (modPow(x, 3n, p) + b) % p;
  let y = modPow(ySquared, (p + 1n) / 4n, p);

  const isYOdd = y % 2n === 1n;
  const shouldBeOdd = prefix === 0x03;

  if (isYOdd !== shouldBeOdd) {
    y = p - y;
  }

  const xBuf = Buffer.from(x.toString(16).padStart(64, '0'), 'hex');
  const yBuf = Buffer.from(y.toString(16).padStart(64, '0'), 'hex');

  return Buffer.concat([xBuf, yBuf]);
}

function modPow(base, exp, mod) {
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

function printResults(wallet) {
  console.log(`\n${colors.green}${colors.bright}═══════════════════════════════════════════════════════════════════${colors.reset}\n`);

  console.log(`${colors.red}${colors.bright}🔐 SEED PHRASE (WRITE DOWN AND STORE SECURELY - NEVER SHARE):${colors.reset}`);
  console.log(`${colors.yellow}${colors.bright}`);

  // Print mnemonic words in a grid
  const words = wallet.mnemonic.split(' ');
  for (let i = 0; i < words.length; i += 4) {
    const row = words.slice(i, i + 4).map((word, j) => {
      const num = (i + j + 1).toString().padStart(2, ' ');
      return `${num}. ${word.padEnd(10)}`;
    }).join('  ');
    console.log(`   ${row}`);
  }
  console.log(`${colors.reset}`);

  console.log(`\n${colors.green}${colors.bright}═══════════════════════════════════════════════════════════════════${colors.reset}\n`);

  console.log(`${colors.cyan}${colors.bright}📋 XPUB (COPY THIS TO YOUR SERVER'S .env FILE):${colors.reset}`);
  console.log(`${colors.green}\nMASTER_XPUB="${wallet.xpub}"${colors.reset}\n`);

  console.log(`${colors.blue}Derivation Path: ${wallet.derivationPath}${colors.reset}`);

  console.log(`\n${colors.cyan}${colors.bright}📍 SAMPLE ADDRESSES (for verification):${colors.reset}`);
  console.log(`${colors.blue}These are the first addresses that will be generated for merchant 0:${colors.reset}\n`);

  wallet.addresses.forEach((addr) => {
    console.log(`   Index ${addr.index}: ${colors.green}${addr.address}${colors.reset}`);
    console.log(`   Path:    ${colors.blue}${addr.path}${colors.reset}\n`);
  });

  console.log(`${colors.green}${colors.bright}═══════════════════════════════════════════════════════════════════${colors.reset}\n`);
}

function printNextSteps() {
  console.log(`${colors.cyan}${colors.bright}NEXT STEPS:${colors.reset}`);
  console.log(`
1. ${colors.yellow}Write down the seed phrase${colors.reset} on paper (or metal for durability)
2. ${colors.yellow}Store the seed phrase${colors.reset} in a secure location (safe, bank vault)
3. ${colors.yellow}Copy the MASTER_XPUB${colors.reset} value to your server's .env file
4. ${colors.yellow}Verify${colors.reset} the first address matches when running the server
5. ${colors.yellow}Clear your terminal history:${colors.reset} history -c && history -w
6. ${colors.yellow}Test${colors.reset} by sending a small amount to the first address
`);
}

// Main execution
printBanner();
printSecurityWarnings();

console.log(`\n${colors.cyan}Generating new HD wallet...${colors.reset}\n`);

try {
  const wallet = generateWallet();
  printResults(wallet);
  printNextSteps();
} catch (error) {
  console.error(`${colors.red}Error generating wallet: ${error.message}${colors.reset}`);
  process.exit(1);
}
