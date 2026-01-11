/**
 * Merchant Routes
 *
 * - GET /merchant/profile - Get merchant profile
 * - PUT /merchant/profile - Update merchant profile
 * - PUT /merchant/payout-address - Update payout address (requires password)
 * - GET /merchant/webhook-secret - Get webhook secret
 * - POST /merchant/webhook-secret/regenerate - Regenerate webhook secret
 * - GET /merchant/invoices - List merchant invoices
 * - GET /merchant/stats - Get merchant statistics
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import * as argon2 from 'argon2';
import { prisma } from '@payment-gateway/prisma';
import { generateWebhookSecret, isValidTronAddress } from '@payment-gateway/shared';
import { authenticate } from '../middleware/auth';

// Validation schemas
const updateProfileSchema = z.object({
  displayName: z.string().min(1).max(100).optional(),
  webhookUrl: z.string().url().nullable().optional(),
});

const updatePayoutAddressSchema = z.object({
  payoutAddress: z.string().refine(isValidTronAddress, 'Invalid TRON address'),
  currentPassword: z.string().min(1, 'Current password is required'),
});

export async function merchantRoutes(app: FastifyInstance) {
  // All routes require authentication
  app.addHook('preHandler', authenticate);

  /**
   * GET /merchant/profile
   * Get merchant profile details
   */
  app.get('/profile', async (request: FastifyRequest, reply: FastifyReply) => {
    const merchant = await prisma.merchant.findUnique({
      where: { id: request.user.merchantId },
      select: {
        id: true,
        email: true,
        displayName: true,
        defaultPayoutAddress: true,
        webhookUrl: true,
        twoFactorEnabled: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!merchant) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Merchant not found',
      });
    }

    return reply.send({ merchant });
  });

  /**
   * PUT /merchant/profile
   * Update merchant profile
   */
  app.put('/profile', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = updateProfileSchema.parse(request.body);

    const merchant = await prisma.merchant.update({
      where: { id: request.user.merchantId },
      data: {
        ...(body.displayName && { displayName: body.displayName }),
        ...(body.webhookUrl !== undefined && { webhookUrl: body.webhookUrl }),
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        defaultPayoutAddress: true,
        webhookUrl: true,
        updatedAt: true,
      },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        merchantId: merchant.id,
        entityType: 'merchant',
        entityId: merchant.id,
        action: 'profile_updated',
        actorType: 'merchant',
        actorId: merchant.id,
        newState: body,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({ merchant });
  });

  /**
   * PUT /merchant/payout-address
   * Update payout address (requires password re-entry for security)
   */
  app.put('/payout-address', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = updatePayoutAddressSchema.parse(request.body);

    // Get merchant with password hash
    const merchant = await prisma.merchant.findUnique({
      where: { id: request.user.merchantId },
    });

    if (!merchant) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Merchant not found',
      });
    }

    // Verify current password
    const validPassword = await argon2.verify(merchant.passwordHash, body.currentPassword);

    if (!validPassword) {
      return reply.status(401).send({
        error: 'Unauthorized',
        message: 'Invalid password',
      });
    }

    const previousAddress = merchant.defaultPayoutAddress;

    // Update payout address
    const updated = await prisma.merchant.update({
      where: { id: request.user.merchantId },
      data: { defaultPayoutAddress: body.payoutAddress },
      select: {
        id: true,
        defaultPayoutAddress: true,
        updatedAt: true,
      },
    });

    // Audit log (important for security)
    await prisma.auditLog.create({
      data: {
        merchantId: merchant.id,
        entityType: 'merchant',
        entityId: merchant.id,
        action: 'payout_address_changed',
        actorType: 'merchant',
        actorId: merchant.id,
        previousState: { defaultPayoutAddress: previousAddress },
        newState: { defaultPayoutAddress: body.payoutAddress },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      message: 'Payout address updated successfully',
      merchant: updated,
    });
  });

  /**
   * GET /merchant/webhook-secret
   * Get the webhook secret for signature verification
   */
  app.get('/webhook-secret', async (request: FastifyRequest, reply: FastifyReply) => {
    const merchant = await prisma.merchant.findUnique({
      where: { id: request.user.merchantId },
      select: { webhookSecret: true },
    });

    if (!merchant) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Merchant not found',
      });
    }

    return reply.send({ webhookSecret: merchant.webhookSecret });
  });

  /**
   * POST /merchant/webhook-secret/regenerate
   * Generate a new webhook secret
   */
  app.post('/webhook-secret/regenerate', async (request: FastifyRequest, reply: FastifyReply) => {
    const newSecret = generateWebhookSecret();

    const merchant = await prisma.merchant.update({
      where: { id: request.user.merchantId },
      data: { webhookSecret: newSecret },
      select: { id: true, webhookSecret: true },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        merchantId: merchant.id,
        entityType: 'merchant',
        entityId: merchant.id,
        action: 'webhook_secret_regenerated',
        actorType: 'merchant',
        actorId: merchant.id,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      message: 'Webhook secret regenerated',
      webhookSecret: merchant.webhookSecret,
    });
  });

  /**
   * GET /merchant/invoices
   * List all invoices for merchant
   */
  app.get('/invoices', async (request: FastifyRequest, reply: FastifyReply) => {
    const { status, page = '1', limit = '20' } = request.query as {
      status?: string;
      page?: string;
      limit?: string;
    };

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const where = {
      merchantId: request.user.merchantId,
      ...(status && { status: status.toUpperCase() as any }),
    };

    const [invoices, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limitNum,
        include: {
          product: { select: { name: true } },
          payments: {
            select: {
              id: true,
              txid: true,
              amountUsdt: true,
              fromAddress: true,
              blockTime: true,
            },
          },
        },
      }),
      prisma.invoice.count({ where }),
    ]);

    return reply.send({
      invoices,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  });

  /**
   * GET /merchant/stats
   * Get merchant statistics
   */
  app.get('/stats', async (request: FastifyRequest, reply: FastifyReply) => {
    const merchantId = request.user.merchantId;

    const [
      totalInvoices,
      paidInvoices,
      pendingInvoices,
      expiredInvoices,
      totalRevenue,
      recentPayments,
    ] = await Promise.all([
      prisma.invoice.count({ where: { merchantId } }),
      prisma.invoice.count({ where: { merchantId, status: 'PAID' } }),
      prisma.invoice.count({ where: { merchantId, status: 'PENDING' } }),
      prisma.invoice.count({ where: { merchantId, status: 'EXPIRED' } }),
      prisma.invoice.aggregate({
        where: { merchantId, status: 'PAID' },
        _sum: { paidAmount: true },
      }),
      prisma.payment.findMany({
        where: { invoice: { merchantId } },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          invoice: { select: { id: true, amountUsdt: true } },
        },
      }),
    ]);

    return reply.send({
      stats: {
        totalInvoices,
        paidInvoices,
        pendingInvoices,
        expiredInvoices,
        totalRevenue: totalRevenue._sum.paidAmount?.toString() || '0',
        conversionRate: totalInvoices > 0 ? (paidInvoices / totalInvoices * 100).toFixed(2) : '0',
      },
      recentPayments,
    });
  });
}
