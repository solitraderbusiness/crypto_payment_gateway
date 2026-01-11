/**
 * Invoice Routes
 *
 * - POST /invoices - Create an invoice (from payment link or direct)
 * - GET /invoices/:id - Get invoice status (public)
 * - GET /invoices/:id/qr - Get QR code for invoice
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { prisma } from '@payment-gateway/prisma';
import { createInvoice, getInvoiceById } from '../services/invoice.service';
import { authenticate, optionalAuth } from '../middleware/auth';
import { config } from '../config';

// Validation schemas
const createInvoiceSchema = z.object({
  paymentLinkSlug: z.string().optional(),
  paymentLinkId: z.string().uuid().optional(),
  productId: z.string().uuid().optional(),
  amountUsdt: z.string().regex(/^\d+(\.\d{1,6})?$/, 'Invalid amount format').optional(),
}).refine(
  (data) => data.paymentLinkSlug || data.paymentLinkId || (data.productId && data.amountUsdt),
  'Either paymentLinkSlug, paymentLinkId, or productId with amountUsdt is required'
);

export async function invoiceRoutes(app: FastifyInstance) {
  /**
   * POST /invoices
   * Create a new invoice
   */
  app.post(
    '/',
    { preHandler: optionalAuth },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const body = createInvoiceSchema.parse(request.body);

      let merchantId: string;
      let productId: string | undefined;
      let paymentLinkId: string | undefined;
      let amountUsdt: string;

      // Resolve from payment link
      if (body.paymentLinkSlug || body.paymentLinkId) {
        const paymentLink = await prisma.paymentLink.findFirst({
          where: body.paymentLinkSlug
            ? { slug: body.paymentLinkSlug, active: true }
            : { id: body.paymentLinkId, active: true },
          include: {
            product: {
              include: {
                merchant: { select: { id: true } },
              },
            },
          },
        });

        if (!paymentLink) {
          return reply.status(404).send({
            error: 'Not Found',
            message: 'Payment link not found or inactive',
          });
        }

        if (!paymentLink.product.active) {
          return reply.status(400).send({
            error: 'Bad Request',
            message: 'Product is no longer available',
          });
        }

        merchantId = paymentLink.product.merchant.id;
        productId = paymentLink.product.id;
        paymentLinkId = paymentLink.id;
        amountUsdt = paymentLink.product.priceUsdt.toString();
      }
      // Direct product invoice (requires auth)
      else if (body.productId) {
        if (!request.user) {
          return reply.status(401).send({
            error: 'Unauthorized',
            message: 'Authentication required for direct product invoices',
          });
        }

        const product = await prisma.product.findFirst({
          where: {
            id: body.productId,
            merchantId: request.user.merchantId,
            active: true,
          },
        });

        if (!product) {
          return reply.status(404).send({
            error: 'Not Found',
            message: 'Product not found',
          });
        }

        merchantId = request.user.merchantId;
        productId = product.id;
        amountUsdt = body.amountUsdt || product.priceUsdt.toString();
      } else {
        return reply.status(400).send({
          error: 'Bad Request',
          message: 'Invalid invoice creation request',
        });
      }

      // Create the invoice
      const invoice = await createInvoice({
        merchantId,
        productId,
        paymentLinkId,
        amountUsdt,
      });

      return reply.status(201).send({
        invoice: {
          id: invoice.id,
          amountUsdt: invoice.amountUsdt.toString(),
          currency: invoice.currency,
          chain: invoice.chain,
          depositAddress: invoice.depositAddress,
          status: invoice.status,
          paidAmount: invoice.paidAmount.toString(),
          expiresAt: invoice.expiresAt.toISOString(),
          createdAt: invoice.createdAt.toISOString(),
        },
      });
    }
  );

  /**
   * GET /invoices/:id
   * Get invoice status (public endpoint)
   */
  app.get('/:id', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const invoice = await getInvoiceById(id);

    if (!invoice) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Invoice not found',
      });
    }

    // Get product info if available
    let productInfo = null;
    if (invoice.productId) {
      const product = await prisma.product.findUnique({
        where: { id: invoice.productId },
        select: { name: true, description: true, successUrl: true },
      });
      productInfo = product;
    }

    // Check if expired
    const now = new Date();
    const isExpired = invoice.status === 'EXPIRED' ||
      (invoice.status === 'PENDING' && invoice.expiresAt < now);

    return reply.send({
      invoice: {
        id: invoice.id,
        amountUsdt: invoice.amountUsdt.toString(),
        currency: invoice.currency,
        chain: invoice.chain,
        depositAddress: invoice.depositAddress,
        status: isExpired && invoice.status === 'PENDING' ? 'EXPIRED' : invoice.status,
        paidAmount: invoice.paidAmount.toString(),
        expiresAt: invoice.expiresAt.toISOString(),
        paidAt: invoice.paidAt?.toISOString() || null,
        createdAt: invoice.createdAt.toISOString(),
        payments: invoice.payments.map((p) => ({
          id: p.id,
          txid: p.txid,
          fromAddress: p.fromAddress,
          amountUsdt: p.amountUsdt.toString(),
          blockTime: p.blockTime.toISOString(),
        })),
      },
      product: productInfo,
      successUrl: productInfo?.successUrl || null,
    });
  });

  /**
   * GET /invoices/:id/qr
   * Generate QR code data for the invoice
   */
  app.get('/:id/qr', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const invoice = await prisma.invoice.findUnique({
      where: { id },
      select: {
        depositAddress: true,
        amountUsdt: true,
        status: true,
      },
    });

    if (!invoice) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Invoice not found',
      });
    }

    // Generate TRON URI for QR code
    // Format: tron:{address}?amount={amount}&token=USDT
    // Note: TRON doesn't have a standard URI scheme, so we use the address directly
    const qrData = invoice.depositAddress;

    return reply.send({
      qrData,
      address: invoice.depositAddress,
      amountUsdt: invoice.amountUsdt.toString(),
      network: 'TRON (TRC20)',
      token: 'USDT',
    });
  });
}
