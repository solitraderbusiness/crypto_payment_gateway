/**
 * Authentication Routes
 *
 * - POST /auth/register - Create new merchant account
 * - POST /auth/login - Login and get JWT token
 * - POST /auth/logout - Clear auth cookie
 * - GET /auth/me - Get current user info
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import * as argon2 from 'argon2';
import { prisma } from '@payment-gateway/prisma';
import { generateWebhookSecret, isValidTronAddress } from '@payment-gateway/shared';
import { config } from '../config';
import { authenticate } from '../middleware/auth';

// Validation schemas
const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  displayName: z.string().min(1, 'Display name is required').max(100),
  defaultPayoutAddress: z
    .string()
    .optional()
    .refine((val) => !val || isValidTronAddress(val), 'Invalid TRON address'),
});

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export async function authRoutes(app: FastifyInstance) {
  /**
   * POST /auth/register
   * Create a new merchant account
   */
  app.post('/register', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = registerSchema.parse(request.body);

    // Check if email already exists
    const existing = await prisma.merchant.findUnique({
      where: { email: body.email.toLowerCase() },
    });

    if (existing) {
      return reply.status(409).send({
        error: 'Conflict',
        message: 'Email already registered',
      });
    }

    // Get next merchant index for HD derivation
    const lastMerchant = await prisma.merchant.findFirst({
      orderBy: { merchantIndex: 'desc' },
      select: { merchantIndex: true },
    });
    const merchantIndex = (lastMerchant?.merchantIndex ?? -1) + 1;

    // Hash password with Argon2id
    const passwordHash = await argon2.hash(body.password, {
      type: argon2.argon2id,
      memoryCost: 65536, // 64 MB
      timeCost: 3,
      parallelism: 4,
    });

    // Generate webhook secret
    const webhookSecret = generateWebhookSecret();

    // Create merchant
    const merchant = await prisma.merchant.create({
      data: {
        email: body.email.toLowerCase(),
        passwordHash,
        displayName: body.displayName,
        defaultPayoutAddress: body.defaultPayoutAddress || null,
        webhookSecret,
        merchantIndex,
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        defaultPayoutAddress: true,
        createdAt: true,
      },
    });

    // Create audit log
    await prisma.auditLog.create({
      data: {
        merchantId: merchant.id,
        entityType: 'merchant',
        entityId: merchant.id,
        action: 'created',
        actorType: 'merchant',
        actorId: merchant.id,
        newState: { email: merchant.email, displayName: merchant.displayName },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    // Generate JWT
    const token = app.jwt.sign(
      { merchantId: merchant.id, email: merchant.email },
      { expiresIn: '7d' }
    );

    // Set cookie
    reply.setCookie('token', token, {
      httpOnly: true,
      secure: config.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60, // 7 days
    });

    return reply.status(201).send({
      message: 'Account created successfully',
      merchant,
      token, // Also return token in body for API clients
    });
  });

  /**
   * POST /auth/login
   * Login with email and password
   */
  app.post('/login', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = loginSchema.parse(request.body);

    // Find merchant
    const merchant = await prisma.merchant.findUnique({
      where: { email: body.email.toLowerCase() },
    });

    if (!merchant) {
      return reply.status(401).send({
        error: 'Unauthorized',
        message: 'Invalid email or password',
      });
    }

    // Verify password
    const validPassword = await argon2.verify(merchant.passwordHash, body.password);

    if (!validPassword) {
      return reply.status(401).send({
        error: 'Unauthorized',
        message: 'Invalid email or password',
      });
    }

    // Generate JWT
    const token = app.jwt.sign(
      { merchantId: merchant.id, email: merchant.email },
      { expiresIn: '7d' }
    );

    // Set cookie
    reply.setCookie('token', token, {
      httpOnly: true,
      secure: config.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60, // 7 days
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        merchantId: merchant.id,
        entityType: 'merchant',
        entityId: merchant.id,
        action: 'login',
        actorType: 'merchant',
        actorId: merchant.id,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      message: 'Login successful',
      merchant: {
        id: merchant.id,
        email: merchant.email,
        displayName: merchant.displayName,
        defaultPayoutAddress: merchant.defaultPayoutAddress,
      },
      token,
    });
  });

  /**
   * POST /auth/logout
   * Clear auth cookie
   */
  app.post('/logout', async (_request: FastifyRequest, reply: FastifyReply) => {
    reply.clearCookie('token', { path: '/' });
    return reply.send({ message: 'Logged out successfully' });
  });

  /**
   * GET /auth/me
   * Get current authenticated user
   */
  app.get(
    '/me',
    { preHandler: authenticate },
    async (request: FastifyRequest, reply: FastifyReply) => {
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
          _count: {
            select: {
              products: true,
              invoices: true,
            },
          },
        },
      });

      if (!merchant) {
        return reply.status(404).send({
          error: 'Not Found',
          message: 'Merchant not found',
        });
      }

      return reply.send({ merchant });
    }
  );
}
