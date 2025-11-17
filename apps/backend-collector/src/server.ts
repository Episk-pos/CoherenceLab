/**
 * CoherenceLab Backend Collector
 * Main server entry point
 */

import Fastify from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import jwt from '@fastify/jwt';
import websocket from '@fastify/websocket';
import { config } from './config/index.js';
import { authMiddleware } from './lib/auth-middleware.js';
import { authRoutes } from './modules/auth/routes.js';
import { deviceRoutes } from './modules/devices/routes.js';
import { profileRoutes } from './modules/profiles/routes.js';
import { metricsRoutes } from './modules/metrics/routes.js';
import { entropyWebSocket } from './modules/ingestion/websocket.js';
import { initializeSpool } from './modules/storage/spool.js';
import { startMaintenanceScheduler } from './modules/maintenance/rolling-window.js';
import prisma from './lib/prisma.js';

// Create Fastify instance
const fastify = Fastify({
  logger: {
    level: config.nodeEnv === 'development' ? 'debug' : 'info',
    transport: config.nodeEnv === 'development' ? {
      target: 'pino-pretty',
      options: {
        translateTime: 'HH:MM:ss Z',
        ignore: 'pid,hostname',
      },
    } : undefined,
  },
});

// Register plugins
await fastify.register(cors, {
  origin: config.cors.origin,
  credentials: true,
});

await fastify.register(cookie);

await fastify.register(jwt, {
  secret: config.jwt.secret,
  sign: {
    expiresIn: config.jwt.expiresIn,
  },
});

await fastify.register(websocket);

// Decorate fastify with authentication method
fastify.decorate('authenticate', authMiddleware);

// Health check endpoints
fastify.get('/healthz', async () => {
  return { status: 'ok' };
});

fastify.get('/readyz', async (request, reply) => {
  try {
    // Check database connection
    await prisma.$queryRaw`SELECT 1`;
    return { status: 'ready' };
  } catch (error) {
    return reply.status(503).send({ status: 'not_ready', error: 'Database unavailable' });
  }
});

// Register routes
await fastify.register(authRoutes, { prefix: '/api/auth' });
await fastify.register(deviceRoutes, { prefix: '/api/devices' });
await fastify.register(profileRoutes, { prefix: '/api' });
await fastify.register(metricsRoutes, { prefix: '/api/metrics' });

// Register WebSocket handler
await fastify.register(entropyWebSocket);

// Root endpoint
fastify.get('/', async () => {
  return {
    name: 'CoherenceLab Backend Collector',
    version: '0.1.0',
    status: 'running',
  };
});

// Error handler
fastify.setErrorHandler((error, request, reply) => {
  fastify.log.error(error);

  // Zod validation errors
  if (error.name === 'ZodError') {
    return reply.status(400).send({
      error: 'Validation error',
      details: error.message,
    });
  }

  // Default error response
  const statusCode = error.statusCode || 500;
  reply.status(statusCode).send({
    error: error.message || 'Internal server error',
  });
});

// Graceful shutdown
const shutdown = async () => {
  fastify.log.info('Shutting down gracefully...');

  await fastify.close();
  await prisma.$disconnect();

  process.exit(0);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Start server
const start = async () => {
  try {
    // Initialize spool system
    await initializeSpool();
    fastify.log.info('Spool system initialized');

    // Start maintenance scheduler
    if (config.nodeEnv === 'production' || process.env.ENABLE_MAINTENANCE === 'true') {
      startMaintenanceScheduler();
    } else {
      fastify.log.info('Maintenance scheduler disabled in development (set ENABLE_MAINTENANCE=true to enable)');
    }

    // Start server
    await fastify.listen({
      port: config.port,
      host: '0.0.0.0',
    });

    fastify.log.info(`Server listening on http://localhost:${config.port}`);
  } catch (error) {
    fastify.log.error(error);
    process.exit(1);
  }
};

start();
