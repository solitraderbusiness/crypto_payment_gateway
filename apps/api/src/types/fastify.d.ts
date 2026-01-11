import { JWTPayload } from '../middleware/auth';

declare module 'fastify' {
  interface FastifyRequest {
    user: JWTPayload;
  }
}
