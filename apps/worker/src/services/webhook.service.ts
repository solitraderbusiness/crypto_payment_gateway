/**
 * Webhook Delivery Service
 *
 * Handles webhook delivery with retries and exponential backoff
 */

import { prisma } from '@payment-gateway/prisma';
import { generateWebhookSignature } from '@payment-gateway/shared';
import { config, webhookRetryDelays } from '../config';

/**
 * Deliver a webhook
 */
export async function deliverWebhook(deliveryId: string): Promise<boolean> {
  const delivery = await prisma.webhookDelivery.findUnique({
    where: { id: deliveryId },
    include: {
      merchant: {
        select: { webhookSecret: true },
      },
    },
  });

  if (!delivery) {
    console.error(`Webhook delivery ${deliveryId} not found`);
    return false;
  }

  if (delivery.status === 'SUCCESS') {
    console.log(`Webhook delivery ${deliveryId} already successful`);
    return true;
  }

  const payload = JSON.stringify(delivery.payloadJson);
  const { signature, timestamp } = generateWebhookSignature(
    payload,
    delivery.merchant.webhookSecret,
    delivery.eventId
  );

  try {
    const response = await fetch(delivery.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Signature': signature,
        'X-Timestamp': timestamp.toString(),
        'X-Event-Id': delivery.eventId,
        'User-Agent': 'PaymentGateway-Webhook/1.0',
      },
      body: payload,
      signal: AbortSignal.timeout(30000), // 30 second timeout
    });

    const attemptCount = delivery.attemptCount + 1;
    const now = new Date();

    if (response.ok) {
      // Success!
      await prisma.webhookDelivery.update({
        where: { id: deliveryId },
        data: {
          status: 'SUCCESS',
          attemptCount,
          lastStatusCode: response.status,
          lastAttemptAt: now,
          nextAttemptAt: null,
        },
      });

      console.log(`Webhook ${deliveryId} delivered successfully`);
      return true;
    }

    // Failed - schedule retry if attempts remaining
    const nextRetryDelay = webhookRetryDelays[attemptCount - 1];

    if (attemptCount < config.WEBHOOK_MAX_RETRIES && nextRetryDelay) {
      const nextAttemptAt = new Date(now.getTime() + nextRetryDelay * 1000);

      await prisma.webhookDelivery.update({
        where: { id: deliveryId },
        data: {
          status: 'PENDING',
          attemptCount,
          lastStatusCode: response.status,
          lastError: `HTTP ${response.status}: ${response.statusText}`,
          lastAttemptAt: now,
          nextAttemptAt,
        },
      });

      console.log(
        `Webhook ${deliveryId} failed (${response.status}), retry ${attemptCount}/${config.WEBHOOK_MAX_RETRIES} at ${nextAttemptAt.toISOString()}`
      );
    } else {
      // Exhausted retries
      await prisma.webhookDelivery.update({
        where: { id: deliveryId },
        data: {
          status: 'EXHAUSTED',
          attemptCount,
          lastStatusCode: response.status,
          lastError: `HTTP ${response.status}: ${response.statusText}`,
          lastAttemptAt: now,
          nextAttemptAt: null,
        },
      });

      console.log(`Webhook ${deliveryId} exhausted after ${attemptCount} attempts`);
    }

    return false;
  } catch (error) {
    const attemptCount = delivery.attemptCount + 1;
    const now = new Date();
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    // Schedule retry if attempts remaining
    const nextRetryDelay = webhookRetryDelays[attemptCount - 1];

    if (attemptCount < config.WEBHOOK_MAX_RETRIES && nextRetryDelay) {
      const nextAttemptAt = new Date(now.getTime() + nextRetryDelay * 1000);

      await prisma.webhookDelivery.update({
        where: { id: deliveryId },
        data: {
          status: 'PENDING',
          attemptCount,
          lastError: errorMessage,
          lastAttemptAt: now,
          nextAttemptAt,
        },
      });

      console.log(
        `Webhook ${deliveryId} error: ${errorMessage}, retry ${attemptCount}/${config.WEBHOOK_MAX_RETRIES} at ${nextAttemptAt.toISOString()}`
      );
    } else {
      await prisma.webhookDelivery.update({
        where: { id: deliveryId },
        data: {
          status: 'EXHAUSTED',
          attemptCount,
          lastError: errorMessage,
          lastAttemptAt: now,
          nextAttemptAt: null,
        },
      });

      console.log(`Webhook ${deliveryId} exhausted after ${attemptCount} attempts`);
    }

    return false;
  }
}

/**
 * Get pending webhook deliveries that are due for delivery
 */
export async function getPendingWebhooks() {
  return prisma.webhookDelivery.findMany({
    where: {
      status: 'PENDING',
      nextAttemptAt: { lte: new Date() },
    },
    orderBy: { nextAttemptAt: 'asc' },
    take: 100, // Process in batches
  });
}

/**
 * Process all pending webhooks
 */
export async function processWebhookQueue(): Promise<number> {
  const pending = await getPendingWebhooks();

  if (pending.length === 0) {
    return 0;
  }

  console.log(`Processing ${pending.length} pending webhooks`);

  let successCount = 0;

  for (const delivery of pending) {
    const success = await deliverWebhook(delivery.id);
    if (success) successCount++;

    // Small delay between deliveries to avoid overwhelming endpoints
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  return successCount;
}
