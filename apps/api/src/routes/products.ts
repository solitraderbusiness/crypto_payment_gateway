/**
 * Product Routes
 *
 * - GET /products - List all products
 * - POST /products - Create a product
 * - GET /products/:id - Get product details
 * - PUT /products/:id - Update a product
 * - DELETE /products/:id - Delete a product
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { prisma } from '@payment-gateway/prisma';
import { isValidTronAddress } from '@payment-gateway/shared';
import { authenticate } from '../middleware/auth';

// Validation schemas
const createProductSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  description: z.string().max(2000).optional(),
  priceUsdt: z.string().regex(/^\d+(\.\d{1,6})?$/, 'Invalid price format'),
  active: z.boolean().default(true),
  payoutAddressOverride: z
    .string()
    .nullable()
    .optional()
    .refine((val) => !val || isValidTronAddress(val), 'Invalid TRON address'),
  successUrl: z.string().url().nullable().optional(),
  metadataJson: z.record(z.any()).nullable().optional(),
});

const updateProductSchema = createProductSchema.partial();

export async function productRoutes(app: FastifyInstance) {
  // All routes require authentication
  app.addHook('preHandler', authenticate);

  /**
   * GET /products
   * List all products for the merchant
   */
  app.get('/', async (request: FastifyRequest, reply: FastifyReply) => {
    const { active, page = '1', limit = '20' } = request.query as {
      active?: string;
      page?: string;
      limit?: string;
    };

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const where = {
      merchantId: request.user.merchantId,
      ...(active !== undefined && { active: active === 'true' }),
    };

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limitNum,
        include: {
          _count: {
            select: { paymentLinks: true, invoices: true },
          },
        },
      }),
      prisma.product.count({ where }),
    ]);

    return reply.send({
      products,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  });

  /**
   * POST /products
   * Create a new product
   */
  app.post('/', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = createProductSchema.parse(request.body);

    const product = await prisma.product.create({
      data: {
        merchantId: request.user.merchantId,
        name: body.name,
        description: body.description || null,
        priceUsdt: body.priceUsdt,
        active: body.active,
        payoutAddressOverride: body.payoutAddressOverride || null,
        successUrl: body.successUrl || null,
        metadataJson: body.metadataJson || null,
      },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        merchantId: request.user.merchantId,
        entityType: 'product',
        entityId: product.id,
        action: 'created',
        actorType: 'merchant',
        actorId: request.user.merchantId,
        newState: { name: product.name, priceUsdt: product.priceUsdt.toString() },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({ product });
  });

  /**
   * GET /products/:id
   * Get a specific product
   */
  app.get('/:id', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const product = await prisma.product.findFirst({
      where: {
        id,
        merchantId: request.user.merchantId,
      },
      include: {
        paymentLinks: {
          where: { active: true },
          select: { id: true, slug: true, createdAt: true },
        },
        _count: {
          select: { invoices: true },
        },
      },
    });

    if (!product) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Product not found',
      });
    }

    return reply.send({ product });
  });

  /**
   * PUT /products/:id
   * Update a product
   */
  app.put('/:id', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = updateProductSchema.parse(request.body);

    // Check ownership
    const existing = await prisma.product.findFirst({
      where: { id, merchantId: request.user.merchantId },
    });

    if (!existing) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Product not found',
      });
    }

    const product = await prisma.product.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.priceUsdt !== undefined && { priceUsdt: body.priceUsdt }),
        ...(body.active !== undefined && { active: body.active }),
        ...(body.payoutAddressOverride !== undefined && {
          payoutAddressOverride: body.payoutAddressOverride,
        }),
        ...(body.successUrl !== undefined && { successUrl: body.successUrl }),
        ...(body.metadataJson !== undefined && { metadataJson: body.metadataJson }),
      },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        merchantId: request.user.merchantId,
        entityType: 'product',
        entityId: product.id,
        action: 'updated',
        actorType: 'merchant',
        actorId: request.user.merchantId,
        previousState: { name: existing.name, priceUsdt: existing.priceUsdt.toString() },
        newState: body,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({ product });
  });

  /**
   * DELETE /products/:id
   * Delete a product
   */
  app.delete('/:id', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    // Check ownership
    const existing = await prisma.product.findFirst({
      where: { id, merchantId: request.user.merchantId },
    });

    if (!existing) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Product not found',
      });
    }

    // Soft delete by deactivating (keeps invoice history)
    // Or hard delete if no invoices
    const invoiceCount = await prisma.invoice.count({
      where: { productId: id },
    });

    if (invoiceCount > 0) {
      // Soft delete - just deactivate
      await prisma.product.update({
        where: { id },
        data: { active: false },
      });
    } else {
      // Hard delete
      await prisma.product.delete({ where: { id } });
    }

    // Audit log
    await prisma.auditLog.create({
      data: {
        merchantId: request.user.merchantId,
        entityType: 'product',
        entityId: id,
        action: invoiceCount > 0 ? 'deactivated' : 'deleted',
        actorType: 'merchant',
        actorId: request.user.merchantId,
        previousState: { name: existing.name },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      message: invoiceCount > 0 ? 'Product deactivated' : 'Product deleted',
    });
  });
}
