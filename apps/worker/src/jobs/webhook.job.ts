/**
 * Webhook Delivery Job
 *
 * Processes pending webhook deliveries
 */

import { processWebhookQueue } from '../services/webhook.service';

const WEBHOOK_POLL_INTERVAL_MS = 10000; // 10 seconds

/**
 * Run one cycle of webhook processing
 */
export async function runWebhookCycle(): Promise<number> {
  try {
    const processed = await processWebhookQueue();
    return processed;
  } catch (error) {
    console.error('Webhook processing error:', error);
    return 0;
  }
}

/**
 * Start the webhook processor loop
 */
export async function startWebhookProcessor(): Promise<void> {
  console.log(`Starting webhook processor (interval: ${WEBHOOK_POLL_INTERVAL_MS}ms)`);

  const runCycle = async () => {
    try {
      await runWebhookCycle();
    } catch (error) {
      console.error('Webhook cycle error:', error);
    }
  };

  // Run immediately
  await runCycle();

  // Then run on interval
  setInterval(runCycle, WEBHOOK_POLL_INTERVAL_MS);
}
