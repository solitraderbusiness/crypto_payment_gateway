/**
 * Payment Gateway Worker
 *
 * Background processes:
 * 1. Blockchain Watcher - Monitors TRON for incoming USDT payments
 * 2. Webhook Processor - Delivers webhooks with retry logic
 * 3. Invoice Expiry - Marks expired invoices
 */

import { prisma } from '@payment-gateway/prisma';
import { config } from './config';
import { startWatcher } from './jobs/watcher.job';
import { startWebhookProcessor } from './jobs/webhook.job';

console.log(`
╔════════════════════════════════════════════════════════════════╗
║                                                                ║
║   Payment Gateway Worker                                       ║
║   Non-custodial USDT/TRON Payment Processing                   ║
║                                                                ║
╚════════════════════════════════════════════════════════════════╝
`);

console.log(`Environment: ${config.NODE_ENV}`);
console.log(`Network: ${config.TRON_NETWORK}`);
console.log(`Sandbox mode: ${config.SANDBOX_MODE}`);
console.log(`Poll interval: ${config.CHAIN_POLL_INTERVAL_MS}ms`);
console.log('');

async function main() {
  try {
    // Connect to database
    await prisma.$connect();
    console.log('✓ Database connected');

    // Start the watcher
    await startWatcher();
    console.log('✓ Blockchain watcher started');

    // Start webhook processor
    await startWebhookProcessor();
    console.log('✓ Webhook processor started');

    console.log('\nWorker is running. Press Ctrl+C to stop.\n');
  } catch (error) {
    console.error('Worker startup failed:', error);
    process.exit(1);
  }
}

// Graceful shutdown
async function shutdown() {
  console.log('\nShutting down worker...');

  try {
    await prisma.$disconnect();
    console.log('Database disconnected');
    process.exit(0);
  } catch (error) {
    console.error('Shutdown error:', error);
    process.exit(1);
  }
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Start
main();
