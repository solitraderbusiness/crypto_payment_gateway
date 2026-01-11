/**
 * Authentication Middleware
 *
 * JWT-based authentication using HTTP-only cookies
 */

import { FastifyRequest, FastifyReply } from 'fastify';

export interface JWTPayload {
  merchantId: string;
  email: string;
  iat: number;
  exp: number;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: JWTPayload;
    user: JWTPayload;
  }
}

/**
 * Authenticate request using JWT from cookie
 */
export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    // Try to get token from cookie first, then Authorization header
    const token = request.cookies.token || request.headers.authorization?.replace('Bearer ', '');

    if (!token) {
      return reply.status(401).send({
        error: 'Unauthorized',
        message: 'Authentication required',
      });
    }

    // Verify the token
    const decoded = request.server.jwt.verify<JWTPayload>(token);
    request.user = decoded;
  } catch (error) {
    return reply.status(401).send({
      error: 'Unauthorized',
      message: 'Invalid or expired token',
    });
  }
}

/**
 * Optional authentication - doesn't fail if no token
 */
export async function optionalAuth(
  request: FastifyRequest,
  _reply: FastifyReply
): Promise<void> {
  try {
    const token = request.cookies.token || request.headers.authorization?.replace('Bearer ', '');

    if (token) {
      const decoded = request.server.jwt.verify<JWTPayload>(token);
      request.user = decoded;
    }
  } catch {
    // Ignore errors for optional auth
  }
}
