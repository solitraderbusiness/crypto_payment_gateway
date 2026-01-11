/**
 * API Configuration
 *
 * Loads and validates environment variables
 */

import { z } from 'zod';

const envSchema = z.object({
  // Server
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.string().default('3001').transform(Number),
  API_URL: z.string().default('http://localhost:3001'),
  WEB_URL: z.string().default('http://localhost:3000'),

  // Database
  DATABASE_URL: z.string(),

  // Redis
  REDIS_URL: z.string().default('redis://localhost:6379'),

  // JWT
  JWT_SECRET: z.string().min(32),

  // TRON
  TRON_NETWORK: z.enum(['mainnet', 'shasta', 'nile']).default('mainnet'),
  TRONGRID_API_KEY: z.string().optional(),
  USDT_CONTRACT_ADDRESS: z.string().default('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'),

  // HD Wallet - ONLY XPUB (no private keys!)
  MASTER_XPUB: z.string().min(1),

  // Invoice
  INVOICE_EXPIRY_MINUTES: z.string().default('30').transform(Number),

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: z.string().default('60000').transform(Number),
  RATE_LIMIT_MAX_REQUESTS: z.string().default('30').transform(Number),

  // Sandbox mode
  SANDBOX_MODE: z.string().default('false').transform((v) => v === 'true'),
});

// Parse and validate environment
function loadConfig() {
  try {
    return envSchema.parse(process.env);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const missing = error.errors.map((e) => e.path.join('.')).join(', ');
      console.error(`❌ Missing or invalid environment variables: ${missing}`);
      console.error('\nPlease check your .env file and ensure all required variables are set.');
      console.error('See .env.example for reference.\n');
    }
    throw error;
  }
}

export const config = loadConfig();

export type Config = typeof config;
