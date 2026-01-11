/**
 * Payment Processing Service
 *
 * Handles incoming payments and invoice status updates
 */

import { prisma, Prisma } from '@payment-gateway/prisma';
import {
  addUsdtAmounts,
  compareUsdtAmounts,
  createWebhookPayload,
  generateEventId,
} from '@payment-gateway/shared';
import { TRC20Transfer, parseTransfer } from './trongrid.service';

/**
 * Process a detected payment for an invoice
 */
export async function processPayment(
  invoiceId: string,
  transfer: TRC20Transfer
): Promise<{ processed: boolean; status: string; message: string }> {
  const parsed = parseTransfer(transfer);

  // Use transaction to ensure atomicity
  return prisma.$transaction(async (tx) => {
    // Check if payment already recorded (idempotency)
    const existingPayment = await tx.payment.findUnique({
      where: { txid: parsed.txid },
    });

    if (existingPayment) {
      return {
        processed: false,
        status: 'duplicate',
        message: `Payment ${parsed.txid} already recorded`,
      };
    }

    // Get invoice with lock
    const invoice = await tx.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        merchant: {
          select: {
            id: true,
            webhookUrl: true,
            webhookSecret: true,
          },
        },
        product: {
          select: {
            successUrl: true,
          },
        },
      },
    });

    if (!invoice) {
      return {
        processed: false,
        status: 'error',
        message: `Invoice ${invoiceId} not found`,
      };
    }

    const now = new Date();
    const isExpired = invoice.expiresAt < now;
    const isAlreadyPaid = invoice.status === 'PAID';

    // Record the payment
    const payment = await tx.payment.create({
      data: {
        invoiceId,
        txid: parsed.txid,
        fromAddress: parsed.fromAddress,
        toAddress: parsed.toAddress,
        amountUsdt: parsed.amountUsdt,
        amountRaw: parsed.amountRaw,
        blockTime: parsed.blockTime,
        isPostExpiry: isExpired,
        isExtra: isAlreadyPaid,
        rawJson: parsed.rawJson as Prisma.InputJsonValue,
      },
    });

    // If invoice is already paid or expired, just record the payment
    if (isAlreadyPaid) {
      console.log(`Invoice ${invoiceId} already paid, recording extra payment ${parsed.txid}`);
      return {
        processed: true,
        status: 'extra',
        message: `Extra payment recorded for already-paid invoice`,
      };
    }

    if (isExpired) {
      console.log(`Invoice ${invoiceId} expired, recording post-expiry payment ${parsed.txid}`);
      return {
        processed: true,
        status: 'post_expiry',
        message: `Payment recorded for expired invoice`,
      };
    }

    // Calculate new paid amount
    const newPaidAmount = addUsdtAmounts(invoice.paidAmount.toString(), parsed.amountUsdt);
    const requiredAmount = invoice.amountUsdt.toString();

    // Determine new status
    let newStatus: 'PENDING' | 'PARTIAL' | 'PAID';
    const comparison = compareUsdtAmounts(newPaidAmount, requiredAmount);

    if (comparison >= 0) {
      // Paid in full (or overpaid)
      newStatus = 'PAID';
    } else {
      // Underpaid
      newStatus = 'PARTIAL';
    }

    // Update invoice
    const updatedInvoice = await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        status: newStatus,
        paidAmount: newPaidAmount,
        ...(newStatus === 'PAID' && { paidAt: now }),
      },
    });

    // Create audit log
    await tx.auditLog.create({
      data: {
        merchantId: invoice.merchantId,
        entityType: 'invoice',
        entityId: invoiceId,
        action: `payment_received_${newStatus.toLowerCase()}`,
        actorType: 'system',
        previousState: {
          status: invoice.status,
          paidAmount: invoice.paidAmount.toString(),
        },
        newState: {
          status: newStatus,
          paidAmount: newPaidAmount,
          txid: parsed.txid,
          paymentAmount: parsed.amountUsdt,
        },
      },
    });

    // Queue webhook if merchant has webhook URL
    if (invoice.merchant.webhookUrl) {
      const eventType = newStatus === 'PAID' ? 'invoice.paid' : 'invoice.partial';

      const payload = createWebhookPayload(eventType, updatedInvoice, payment);

      await tx.webhookDelivery.create({
        data: {
          merchantId: invoice.merchantId,
          invoiceId,
          eventId: payload.event_id,
          eventType: newStatus === 'PAID' ? 'INVOICE_PAID' : 'INVOICE_PARTIAL',
          url: invoice.merchant.webhookUrl,
          payloadJson: payload as Prisma.InputJsonValue,
          status: 'PENDING',
          nextAttemptAt: new Date(),
        },
      });
    }

    console.log(
      `Invoice ${invoiceId} updated: ${invoice.status} → ${newStatus}, paid: ${newPaidAmount}/${requiredAmount}`
    );

    return {
      processed: true,
      status: newStatus.toLowerCase(),
      message: `Invoice updated to ${newStatus}`,
    };
  });
}

/**
 * Expire old pending invoices
 */
export async function expireInvoices(): Promise<number> {
  const now = new Date();

  // Find invoices to expire
  const invoicesToExpire = await prisma.invoice.findMany({
    where: {
      status: { in: ['PENDING', 'PARTIAL'] },
      expiresAt: { lt: now },
    },
    include: {
      merchant: {
        select: {
          id: true,
          webhookUrl: true,
          webhookSecret: true,
        },
      },
    },
  });

  let expiredCount = 0;

  for (const invoice of invoicesToExpire) {
    await prisma.$transaction(async (tx) => {
      // Update status
      const updated = await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: 'EXPIRED' },
      });

      // Audit log
      await tx.auditLog.create({
        data: {
          merchantId: invoice.merchantId,
          entityType: 'invoice',
          entityId: invoice.id,
          action: 'expired',
          actorType: 'system',
          previousState: { status: invoice.status },
          newState: { status: 'EXPIRED' },
        },
      });

      // Queue webhook if merchant has webhook URL
      if (invoice.merchant.webhookUrl) {
        const payload = createWebhookPayload('invoice.expired', updated);

        await tx.webhookDelivery.create({
          data: {
            merchantId: invoice.merchantId,
            invoiceId: invoice.id,
            eventId: generateEventId(),
            eventType: 'INVOICE_EXPIRED',
            url: invoice.merchant.webhookUrl,
            payloadJson: payload as Prisma.InputJsonValue,
            status: 'PENDING',
            nextAttemptAt: new Date(),
          },
        });
      }
    });

    expiredCount++;
    console.log(`Invoice ${invoice.id} expired`);
  }

  return expiredCount;
}

/**
 * Get pending invoices for watching
 */
export async function getPendingInvoices() {
  return prisma.invoice.findMany({
    where: {
      status: { in: ['PENDING', 'PARTIAL'] },
      expiresAt: { gt: new Date() },
    },
    select: {
      id: true,
      depositAddress: true,
      amountUsdt: true,
      paidAmount: true,
      createdAt: true,
      expiresAt: true,
    },
  });
}
