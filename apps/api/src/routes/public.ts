/**
 * Public Routes
 *
 * - GET /pay/:slug - Get payment link details for checkout
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '@payment-gateway/prisma';

export async function publicRoutes(app: FastifyInstance) {
  /**
   * GET /pay/:slug
   * Get payment link details for the checkout page
   */
  app.get('/:slug', async (request: FastifyRequest, reply: FastifyReply) => {
    const { slug } = request.params as { slug: string };

    const paymentLink = await prisma.paymentLink.findFirst({
      where: { slug, active: true },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            description: true,
            priceUsdt: true,
            active: true,
            successUrl: true,
            merchant: {
              select: {
                displayName: true,
              },
            },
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
        error: 'Unavailable',
        message: 'This product is no longer available',
      });
    }

    return reply.send({
      paymentLink: {
        id: paymentLink.id,
        slug: paymentLink.slug,
        product: {
          id: paymentLink.product.id,
          name: paymentLink.product.name,
          description: paymentLink.product.description,
          priceUsdt: paymentLink.product.priceUsdt.toString(),
          successUrl: paymentLink.product.successUrl,
        },
        merchant: {
          displayName: paymentLink.product.merchant.displayName,
        },
      },
    });
  });
}
