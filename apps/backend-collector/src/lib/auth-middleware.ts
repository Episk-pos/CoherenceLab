/**
 * Authentication middleware for Fastify
 */

import { FastifyRequest, FastifyReply } from 'fastify';

declare module 'fastify' {
  interface FastifyRequest {
    user: {
      userId: string;
      email: string;
      role: string;
    };
  }
}

export async function authMiddleware(request: FastifyRequest, reply: FastifyReply) {
  try {
    // Try to verify JWT from Authorization header or cookie
    const token =
      request.headers.authorization?.replace('Bearer ', '') ||
      request.cookies.auth_token;

    if (!token) {
      return reply.status(401).send({
        error: 'Authentication required',
      });
    }

    // Verify JWT
    const decoded = await request.server.jwt.verify(token);

    // Attach user info to request
    request.user = {
      userId: decoded.userId,
      email: decoded.email,
      role: decoded.role,
    };

  } catch (error) {
    return reply.status(401).send({
      error: 'Invalid or expired token',
    });
  }
}
