/**
 * Webhook Routes
 *
 * - POST /webhooks/test - Test webhook signature verification
 * - GET /webhooks/deliveries - List webhook deliveries (authenticated)
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { prisma } from '@payment-gateway/prisma';
import { verifyWebhookSignature } from '@payment-gateway/shared';
import { authenticate } from '../middleware/auth';

const testWebhookSchema = z.object({
  payload: z.record(z.any()),
  signature: z.string(),
  timestamp: z.number(),
  secret: z.string(),
});

export async function webhookRoutes(app: FastifyInstance) {
  /**
   * POST /webhooks/test
   * Test webhook signature verification
   * This helps merchants verify their webhook integration
   */
  app.post('/test', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = testWebhookSchema.parse(request.body);

    const result = verifyWebhookSignature(
      body.payload,
      body.signature,
      body.timestamp,
      body.secret
    );

    return reply.send({
      valid: result.valid,
      error: result.error || null,
      message: result.valid
        ? 'Signature is valid!'
        : `Signature verification failed: ${result.error}`,
    });
  });

  /**
   * GET /webhooks/deliveries
   * List webhook delivery attempts for the merchant
   */
  app.get(
    '/deliveries',
    { preHandler: authenticate },
    async (request: FastifyRequest, reply: FastifyReply) => {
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

      const [deliveries, total] = await Promise.all([
        prisma.webhookDelivery.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limitNum,
          select: {
            id: true,
            eventId: true,
            eventType: true,
            url: true,
            status: true,
            attemptCount: true,
            lastStatusCode: true,
            lastError: true,
            lastAttemptAt: true,
            nextAttemptAt: true,
            createdAt: true,
            invoice: {
              select: { id: true, amountUsdt: true },
            },
          },
        }),
        prisma.webhookDelivery.count({ where }),
      ]);

      return reply.send({
        deliveries,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.ceil(total / limitNum),
        },
      });
    }
  );

  /**
   * GET /webhooks/deliveries/:id
   * Get specific webhook delivery details
   */
  app.get(
    '/deliveries/:id',
    { preHandler: authenticate },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { id } = request.params as { id: string };

      const delivery = await prisma.webhookDelivery.findFirst({
        where: {
          id,
          merchantId: request.user.merchantId,
        },
      });

      if (!delivery) {
        return reply.status(404).send({
          error: 'Not Found',
          message: 'Webhook delivery not found',
        });
      }

      return reply.send({ delivery });
    }
  );

  /**
   * POST /webhooks/deliveries/:id/retry
   * Manually retry a failed webhook delivery
   */
  app.post(
    '/deliveries/:id/retry',
    { preHandler: authenticate },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { id } = request.params as { id: string };

      const delivery = await prisma.webhookDelivery.findFirst({
        where: {
          id,
          merchantId: request.user.merchantId,
        },
      });

      if (!delivery) {
        return reply.status(404).send({
          error: 'Not Found',
          message: 'Webhook delivery not found',
        });
      }

      if (delivery.status === 'SUCCESS') {
        return reply.status(400).send({
          error: 'Bad Request',
          message: 'Cannot retry a successful delivery',
        });
      }

      // Reset for retry
      await prisma.webhookDelivery.update({
        where: { id },
        data: {
          status: 'PENDING',
          nextAttemptAt: new Date(),
        },
      });

      return reply.send({
        message: 'Webhook delivery queued for retry',
      });
    }
  );
}
