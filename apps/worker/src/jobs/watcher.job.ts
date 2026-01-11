/**
 * Blockchain Watcher Job
 *
 * Polls the TRON blockchain for incoming USDT transfers to pending invoice addresses
 */

import { prisma } from '@payment-gateway/prisma';
import { getTransfersForAddress } from '../services/trongrid.service';
import { processPayment, getPendingInvoices, expireInvoices } from '../services/payment.service';
import { config } from '../config';

/**
 * Run one cycle of the blockchain watcher
 */
export async function runWatcherCycle(): Promise<{
  invoicesChecked: number;
  paymentsFound: number;
  invoicesExpired: number;
}> {
  const startTime = Date.now();

  // First, expire any old invoices
  const invoicesExpired = await expireInvoices();

  // Get all pending invoices
  const pendingInvoices = await getPendingInvoices();

  if (pendingInvoices.length === 0) {
    return { invoicesChecked: 0, paymentsFound: 0, invoicesExpired };
  }

  console.log(`Checking ${pendingInvoices.length} pending invoices...`);

  let paymentsFound = 0;

  // Check each invoice for incoming transfers
  for (const invoice of pendingInvoices) {
    try {
      // Get transfers to this address since invoice creation
      const transfers = await getTransfersForAddress(
        invoice.depositAddress,
        invoice.createdAt.getTime()
      );

      // Process each transfer
      for (const transfer of transfers) {
        // Only process if it's to our address and for USDT
        if (transfer.to.toLowerCase() === invoice.depositAddress.toLowerCase()) {
          const result = await processPayment(invoice.id, transfer);

          if (result.processed && result.status !== 'duplicate') {
            paymentsFound++;
            console.log(
              `Payment processed for invoice ${invoice.id}: ${result.status} - ${result.message}`
            );
          }
        }
      }

      // Small delay between API calls to avoid rate limiting
      await new Promise((resolve) => setTimeout(resolve, 200));
    } catch (error) {
      console.error(`Error checking invoice ${invoice.id}:`, error);
    }
  }

  const elapsed = Date.now() - startTime;
  console.log(
    `Watcher cycle completed in ${elapsed}ms: ${pendingInvoices.length} checked, ${paymentsFound} payments, ${invoicesExpired} expired`
  );

  return {
    invoicesChecked: pendingInvoices.length,
    paymentsFound,
    invoicesExpired,
  };
}

/**
 * Start the watcher loop
 */
export async function startWatcher(): Promise<void> {
  console.log(`Starting blockchain watcher (interval: ${config.CHAIN_POLL_INTERVAL_MS}ms)`);

  const runCycle = async () => {
    try {
      await runWatcherCycle();
    } catch (error) {
      console.error('Watcher cycle error:', error);
    }
  };

  // Run immediately
  await runCycle();

  // Then run on interval
  setInterval(runCycle, config.CHAIN_POLL_INTERVAL_MS);
}

/**
 * Update system state with last check timestamp
 */
export async function updateLastCheckTimestamp(): Promise<void> {
  await prisma.systemState.upsert({
    where: { key: 'watcher_last_check' },
    update: { value: new Date().toISOString() },
    create: { key: 'watcher_last_check', value: new Date().toISOString() },
  });
}
