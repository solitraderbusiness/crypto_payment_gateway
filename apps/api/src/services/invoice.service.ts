/**
 * Invoice Service
 *
 * Handles invoice creation with HD wallet address derivation
 */

import { prisma, Prisma } from '@payment-gateway/prisma';
import { deriveAddress, USDT_CONTRACT_ADDRESS } from '@payment-gateway/shared';
import { config } from '../config';

export interface CreateInvoiceParams {
  merchantId: string;
  productId?: string;
  paymentLinkId?: string;
  amountUsdt: string;
}

export interface InvoiceWithPayments {
  id: string;
  merchantId: string;
  productId: string | null;
  paymentLinkId: string | null;
  amountUsdt: Prisma.Decimal;
  currency: string;
  chain: string;
  contractAddress: string;
  depositAddress: string;
  derivationPath: string;
  status: string;
  paidAmount: Prisma.Decimal;
  expiresAt: Date;
  paidAt: Date | null;
  createdAt: Date;
  payments: Array<{
    id: string;
    txid: string;
    fromAddress: string;
    toAddress: string;
    amountUsdt: Prisma.Decimal;
    blockTime: Date;
  }>;
}

/**
 * Create a new invoice with a unique deposit address
 */
export async function createInvoice(params: CreateInvoiceParams): Promise<InvoiceWithPayments> {
  const { merchantId, productId, paymentLinkId, amountUsdt } = params;

  // Get merchant for HD derivation index
  const merchant = await prisma.merchant.findUnique({
    where: { id: merchantId },
    select: { merchantIndex: true },
  });

  if (!merchant) {
    throw new Error('Merchant not found');
  }

  // Get next invoice index for this merchant
  const lastInvoice = await prisma.invoice.findFirst({
    where: { merchantId },
    orderBy: { invoiceIndex: 'desc' },
    select: { invoiceIndex: true },
  });

  const invoiceIndex = (lastInvoice?.invoiceIndex ?? -1) + 1;

  // Derive unique deposit address
  const { address, derivationPath } = deriveAddress(
    config.MASTER_XPUB,
    merchant.merchantIndex,
    invoiceIndex
  );

  // Calculate expiry
  const expiresAt = new Date();
  expiresAt.setMinutes(expiresAt.getMinutes() + config.INVOICE_EXPIRY_MINUTES);

  // Create invoice in transaction
  const invoice = await prisma.invoice.create({
    data: {
      merchantId,
      productId: productId || null,
      paymentLinkId: paymentLinkId || null,
      amountUsdt,
      currency: 'USDT',
      chain: 'TRON',
      contractAddress: config.USDT_CONTRACT_ADDRESS,
      depositAddress: address,
      derivationPath,
      invoiceIndex,
      status: 'PENDING',
      paidAmount: '0',
      expiresAt,
    },
    include: {
      payments: {
        select: {
          id: true,
          txid: true,
          fromAddress: true,
          toAddress: true,
          amountUsdt: true,
          blockTime: true,
        },
      },
    },
  });

  // Audit log
  await prisma.auditLog.create({
    data: {
      merchantId,
      entityType: 'invoice',
      entityId: invoice.id,
      action: 'created',
      actorType: 'system',
      newState: {
        amountUsdt,
        depositAddress: address,
        expiresAt: expiresAt.toISOString(),
      },
    },
  });

  return invoice;
}

/**
 * Get invoice by ID (public)
 */
export async function getInvoiceById(invoiceId: string): Promise<InvoiceWithPayments | null> {
  return prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      payments: {
        select: {
          id: true,
          txid: true,
          fromAddress: true,
          toAddress: true,
          amountUsdt: true,
          blockTime: true,
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
}

/**
 * Get invoice by deposit address
 */
export async function getInvoiceByAddress(depositAddress: string) {
  return prisma.invoice.findFirst({
    where: { depositAddress },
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
}

/**
 * Get all pending invoices that haven't expired (for watcher)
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
      expiresAt: true,
      merchantId: true,
    },
  });
}

/**
 * Update invoice status
 */
export async function updateInvoiceStatus(
  invoiceId: string,
  status: 'PENDING' | 'PARTIAL' | 'PAID' | 'EXPIRED',
  paidAmount?: string,
  paidAt?: Date
) {
  const previousInvoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: { status: true, paidAmount: true },
  });

  const invoice = await prisma.invoice.update({
    where: { id: invoiceId },
    data: {
      status,
      ...(paidAmount !== undefined && { paidAmount }),
      ...(paidAt && { paidAt }),
    },
  });

  // Audit log
  await prisma.auditLog.create({
    data: {
      merchantId: invoice.merchantId,
      entityType: 'invoice',
      entityId: invoiceId,
      action: `status_changed_to_${status.toLowerCase()}`,
      actorType: 'system',
      previousState: {
        status: previousInvoice?.status,
        paidAmount: previousInvoice?.paidAmount.toString(),
      },
      newState: {
        status,
        paidAmount: paidAmount || invoice.paidAmount.toString(),
      },
    },
  });

  return invoice;
}

/**
 * Expire old pending invoices
 */
export async function expireOldInvoices() {
  const result = await prisma.invoice.updateMany({
    where: {
      status: { in: ['PENDING', 'PARTIAL'] },
      expiresAt: { lt: new Date() },
    },
    data: {
      status: 'EXPIRED',
    },
  });

  return result.count;
}
