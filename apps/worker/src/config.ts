/**
 * Worker Configuration
 */

import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  // Database
  DATABASE_URL: z.string(),

  // Redis
  REDIS_URL: z.string().default('redis://localhost:6379'),

  // TRON Configuration
  TRON_NETWORK: z.enum(['mainnet', 'shasta', 'nile']).default('mainnet'),
  TRONGRID_API_KEY: z.string().optional(),
  USDT_CONTRACT_ADDRESS: z.string().default('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'),

  // Watcher Configuration
  CHAIN_POLL_INTERVAL_MS: z.string().default('15000').transform(Number),

  // Webhook Configuration
  WEBHOOK_MAX_RETRIES: z.string().default('10').transform(Number),
  WEBHOOK_RETRY_DELAYS: z.string().default('60,300,900,3600,7200,14400,28800,57600,86400'),

  // Sandbox mode (uses mock responses)
  SANDBOX_MODE: z.string().default('false').transform((v) => v === 'true'),
});

function loadConfig() {
  try {
    return envSchema.parse(process.env);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const missing = error.errors.map((e) => e.path.join('.')).join(', ');
      console.error(`❌ Missing or invalid environment variables: ${missing}`);
    }
    throw error;
  }
}

export const config = loadConfig();

// Parse webhook retry delays
export const webhookRetryDelays = config.WEBHOOK_RETRY_DELAYS.split(',').map(Number);

// TronGrid API endpoints
export const trongridUrl = {
  mainnet: 'https://api.trongrid.io',
  shasta: 'https://api.shasta.trongrid.io',
  nile: 'https://nile.trongrid.io',
}[config.TRON_NETWORK];
