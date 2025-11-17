/**
 * Device management routes
 */

import { FastifyPluginAsync } from 'fastify';
import { createDeviceSchema, updateDeviceSchema } from './schemas.js';
import { generateDeviceToken } from '../../lib/crypto.js';
import prisma from '../../lib/prisma.js';

export const deviceRoutes: FastifyPluginAsync = async (fastify) => {
  // All device routes require authentication
  fastify.addHook('onRequest', fastify.authenticate);

  // GET /api/devices - List user's devices
  fastify.get('/', async (request, reply) => {
    const userId = request.user.userId;

    const devices = await prisma.device.findMany({
      where: { userId },
      include: {
        samplingProfiles: {
          where: { isActive: true },
          select: {
            id: true,
            label: true,
            sampleRateHz: true,
            sampleSizeBytes: true,
          },
        },
        _count: {
          select: {
            entropySamples: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return reply.send({ devices });
  });

  // POST /api/devices - Create new device
  fastify.post('/', async (request, reply) => {
    const userId = request.user.userId;
    const body = createDeviceSchema.parse(request.body);

    // Check device limit (100 per user)
    const deviceCount = await prisma.device.count({
      where: { userId },
    });

    if (deviceCount >= 100) {
      return reply.status(400).send({
        error: 'Maximum device limit reached (100 devices per user)',
      });
    }

    // Generate unique device token
    const deviceToken = generateDeviceToken();

    const device = await prisma.device.create({
      data: {
        userId,
        name: body.name,
        description: body.description,
        clientType: body.clientType,
        deviceToken,
        status: 'active',
      },
    });

    return reply.status(201).send({ device });
  });

  // GET /api/devices/:id - Get device details
  fastify.get('/:id', async (request, reply) => {
    const userId = request.user.userId;
    const { id } = request.params as { id: string };

    const device = await prisma.device.findFirst({
      where: {
        id,
        userId,
      },
      include: {
        samplingProfiles: {
          orderBy: { createdAt: 'desc' },
        },
        _count: {
          select: {
            entropySamples: true,
          },
        },
      },
    });

    if (!device) {
      return reply.status(404).send({
        error: 'Device not found',
      });
    }

    return reply.send({ device });
  });

  // PATCH /api/devices/:id - Update device
  fastify.patch('/:id', async (request, reply) => {
    const userId = request.user.userId;
    const { id } = request.params as { id: string };
    const body = updateDeviceSchema.parse(request.body);

    // Verify ownership
    const existing = await prisma.device.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      return reply.status(404).send({
        error: 'Device not found',
      });
    }

    const device = await prisma.device.update({
      where: { id },
      data: body,
    });

    return reply.send({ device });
  });

  // DELETE /api/devices/:id - Delete device
  fastify.delete('/:id', async (request, reply) => {
    const userId = request.user.userId;
    const { id } = request.params as { id: string };

    // Verify ownership
    const existing = await prisma.device.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      return reply.status(404).send({
        error: 'Device not found',
      });
    }

    // Cascade delete will remove profiles and samples
    await prisma.device.delete({
      where: { id },
    });

    return reply.send({ success: true });
  });

  // POST /api/devices/:id/regenerate-token - Regenerate device token
  fastify.post('/:id/regenerate-token', async (request, reply) => {
    const userId = request.user.userId;
    const { id } = request.params as { id: string };

    // Verify ownership
    const existing = await prisma.device.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      return reply.status(404).send({
        error: 'Device not found',
      });
    }

    const newToken = generateDeviceToken();

    const device = await prisma.device.update({
      where: { id },
      data: { deviceToken: newToken },
    });

    return reply.send({
      device: {
        id: device.id,
        deviceToken: device.deviceToken,
      },
    });
  });
};
