/**
 * Payment Gateway API Server
 *
 * Non-custodial, watch-only USDT/TRON payment gateway
 */

import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import cookie from '@fastify/cookie';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';

import { config } from './config';
import { prisma } from '@payment-gateway/prisma';

// Import routes
import { authRoutes } from './routes/auth';
import { merchantRoutes } from './routes/merchant';
import { productRoutes } from './routes/products';
import { paymentLinkRoutes } from './routes/payment-links';
import { invoiceRoutes } from './routes/invoices';
import { publicRoutes } from './routes/public';
import { webhookRoutes } from './routes/webhooks';

// Create Fastify instance
const app = Fastify({
  logger: {
    level: config.NODE_ENV === 'production' ? 'info' : 'debug',
    transport:
      config.NODE_ENV !== 'production'
        ? {
            target: 'pino-pretty',
            options: { colorize: true },
          }
        : undefined,
  },
  trustProxy: true,
});

// Register plugins
async function registerPlugins() {
  // Security headers
  await app.register(helmet, {
    contentSecurityPolicy: false, // Handled by frontend
  });

  // CORS
  await app.register(cors, {
    origin: [config.WEB_URL, 'http://localhost:3000'],
    credentials: true,
  });

  // Cookies
  await app.register(cookie);

  // JWT
  await app.register(jwt, {
    secret: config.JWT_SECRET,
    cookie: {
      cookieName: 'token',
      signed: false,
    },
  });

  // Rate limiting
  await app.register(rateLimit, {
    max: config.RATE_LIMIT_MAX_REQUESTS,
    timeWindow: config.RATE_LIMIT_WINDOW_MS,
    keyGenerator: (request) => {
      return request.ip;
    },
  });
}

// Register routes
async function registerRoutes() {
  // Health check
  app.get('/health', async () => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  });

  // API version
  app.get('/', async () => {
    return {
      name: 'Crypto Payment Gateway API',
      version: '1.0.0',
      docs: '/docs',
    };
  });

  // Auth routes (public)
  await app.register(authRoutes, { prefix: '/auth' });

  // Merchant routes (authenticated)
  await app.register(merchantRoutes, { prefix: '/merchant' });

  // Product routes (authenticated)
  await app.register(productRoutes, { prefix: '/products' });

  // Payment link routes (authenticated)
  await app.register(paymentLinkRoutes, { prefix: '/payment-links' });

  // Invoice routes (mixed - some authenticated, some public)
  await app.register(invoiceRoutes, { prefix: '/invoices' });

  // Public routes (checkout, payment status)
  await app.register(publicRoutes, { prefix: '/pay' });

  // Webhook routes (for testing webhook signature verification)
  await app.register(webhookRoutes, { prefix: '/webhooks' });
}

// Error handler
app.setErrorHandler((error, request, reply) => {
  app.log.error(error);

  // Zod validation errors
  if (error.name === 'ZodError') {
    return reply.status(400).send({
      error: 'Validation Error',
      message: 'Invalid request data',
      details: JSON.parse(error.message),
    });
  }

  // JWT errors
  if (error.name === 'UnauthorizedError' || error.code === 'FST_JWT_NO_AUTHORIZATION_IN_COOKIE') {
    return reply.status(401).send({
      error: 'Unauthorized',
      message: 'Authentication required',
    });
  }

  // Rate limit errors
  if (error.statusCode === 429) {
    return reply.status(429).send({
      error: 'Too Many Requests',
      message: 'Rate limit exceeded. Please try again later.',
    });
  }

  // Default error
  const statusCode = error.statusCode || 500;
  const message = config.NODE_ENV === 'production' && statusCode === 500
    ? 'Internal Server Error'
    : error.message;

  return reply.status(statusCode).send({
    error: error.name || 'Error',
    message,
  });
});

// Graceful shutdown
async function gracefulShutdown() {
  app.log.info('Shutting down gracefully...');

  try {
    await app.close();
    await prisma.$disconnect();
    app.log.info('Server closed');
    process.exit(0);
  } catch (error) {
    app.log.error('Error during shutdown:', error);
    process.exit(1);
  }
}

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

// Start server
async function start() {
  try {
    await registerPlugins();
    await registerRoutes();

    // Test database connection
    await prisma.$connect();
    app.log.info('Database connected');

    // Start listening
    await app.listen({
      port: config.PORT,
      host: '0.0.0.0',
    });

    app.log.info(`Server running at http://localhost:${config.PORT}`);
    app.log.info(`Environment: ${config.NODE_ENV}`);
    app.log.info(`Sandbox mode: ${config.SANDBOX_MODE}`);
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
}

start();

export { app };
