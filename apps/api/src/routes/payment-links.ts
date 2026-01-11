/**
 * Payment Link Routes
 *
 * - GET /payment-links - List all payment links
 * - POST /payment-links - Create a payment link
 * - GET /payment-links/:id - Get payment link details
 * - PUT /payment-links/:id - Update a payment link
 * - DELETE /payment-links/:id - Deactivate a payment link
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { prisma } from '@payment-gateway/prisma';
import { generateSlug } from '@payment-gateway/shared';
import { authenticate } from '../middleware/auth';
import { config } from '../config';

// Validation schemas
const createPaymentLinkSchema = z.object({
  productId: z.string().uuid('Invalid product ID'),
  slug: z
    .string()
    .min(4, 'Slug must be at least 4 characters')
    .max(50, 'Slug must be at most 50 characters')
    .regex(/^[a-zA-Z0-9-_]+$/, 'Slug can only contain letters, numbers, hyphens, and underscores')
    .optional(),
});

const updatePaymentLinkSchema = z.object({
  active: z.boolean(),
});

export async function paymentLinkRoutes(app: FastifyInstance) {
  // All routes require authentication
  app.addHook('preHandler', authenticate);

  /**
   * GET /payment-links
   * List all payment links for the merchant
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
      product: { merchantId: request.user.merchantId },
      ...(active !== undefined && { active: active === 'true' }),
    };

    const [paymentLinks, total] = await Promise.all([
      prisma.paymentLink.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limitNum,
        include: {
          product: {
            select: { id: true, name: true, priceUsdt: true },
          },
          _count: {
            select: { invoices: true },
          },
        },
      }),
      prisma.paymentLink.count({ where }),
    ]);

    // Add full URL to each payment link
    const paymentLinksWithUrl = paymentLinks.map((link) => ({
      ...link,
      url: `${config.WEB_URL}/pay/${link.slug}`,
    }));

    return reply.send({
      paymentLinks: paymentLinksWithUrl,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  });

  /**
   * POST /payment-links
   * Create a new payment link
   */
  app.post('/', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = createPaymentLinkSchema.parse(request.body);

    // Verify product ownership
    const product = await prisma.product.findFirst({
      where: {
        id: body.productId,
        merchantId: request.user.merchantId,
      },
    });

    if (!product) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Product not found',
      });
    }

    if (!product.active) {
      return reply.status(400).send({
        error: 'Bad Request',
        message: 'Cannot create payment link for inactive product',
      });
    }

    // Generate or validate slug
    let slug = body.slug || generateSlug(12);

    // Check if slug is unique
    const existingSlug = await prisma.paymentLink.findUnique({
      where: { slug },
    });

    if (existingSlug) {
      if (body.slug) {
        return reply.status(409).send({
          error: 'Conflict',
          message: 'This slug is already in use',
        });
      }
      // Generate a new unique slug
      slug = generateSlug(16);
    }

    const paymentLink = await prisma.paymentLink.create({
      data: {
        productId: body.productId,
        slug,
        active: true,
      },
      include: {
        product: {
          select: { id: true, name: true, priceUsdt: true },
        },
      },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        merchantId: request.user.merchantId,
        entityType: 'payment_link',
        entityId: paymentLink.id,
        action: 'created',
        actorType: 'merchant',
        actorId: request.user.merchantId,
        newState: { slug: paymentLink.slug, productId: body.productId },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      paymentLink: {
        ...paymentLink,
        url: `${config.WEB_URL}/pay/${paymentLink.slug}`,
      },
    });
  });

  /**
   * GET /payment-links/:id
   * Get a specific payment link
   */
  app.get('/:id', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const paymentLink = await prisma.paymentLink.findFirst({
      where: {
        id,
        product: { merchantId: request.user.merchantId },
      },
      include: {
        product: {
          select: { id: true, name: true, priceUsdt: true, description: true },
        },
        _count: {
          select: { invoices: true },
        },
      },
    });

    if (!paymentLink) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Payment link not found',
      });
    }

    return reply.send({
      paymentLink: {
        ...paymentLink,
        url: `${config.WEB_URL}/pay/${paymentLink.slug}`,
      },
    });
  });

  /**
   * PUT /payment-links/:id
   * Update a payment link (activate/deactivate)
   */
  app.put('/:id', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = updatePaymentLinkSchema.parse(request.body);

    // Check ownership
    const existing = await prisma.paymentLink.findFirst({
      where: {
        id,
        product: { merchantId: request.user.merchantId },
      },
    });

    if (!existing) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Payment link not found',
      });
    }

    const paymentLink = await prisma.paymentLink.update({
      where: { id },
      data: { active: body.active },
      include: {
        product: {
          select: { id: true, name: true, priceUsdt: true },
        },
      },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        merchantId: request.user.merchantId,
        entityType: 'payment_link',
        entityId: paymentLink.id,
        action: body.active ? 'activated' : 'deactivated',
        actorType: 'merchant',
        actorId: request.user.merchantId,
        previousState: { active: existing.active },
        newState: { active: body.active },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      paymentLink: {
        ...paymentLink,
        url: `${config.WEB_URL}/pay/${paymentLink.slug}`,
      },
    });
  });

  /**
   * DELETE /payment-links/:id
   * Deactivate a payment link
   */
  app.delete('/:id', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    // Check ownership
    const existing = await prisma.paymentLink.findFirst({
      where: {
        id,
        product: { merchantId: request.user.merchantId },
      },
    });

    if (!existing) {
      return reply.status(404).send({
        error: 'Not Found',
        message: 'Payment link not found',
      });
    }

    // Deactivate instead of delete (preserves invoice history)
    await prisma.paymentLink.update({
      where: { id },
      data: { active: false },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        merchantId: request.user.merchantId,
        entityType: 'payment_link',
        entityId: id,
        action: 'deactivated',
        actorType: 'merchant',
        actorId: request.user.merchantId,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({ message: 'Payment link deactivated' });
  });
}
