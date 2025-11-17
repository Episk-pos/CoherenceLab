/**
 * Sampling profile routes
 */

import { FastifyPluginAsync } from 'fastify';
import { createProfileSchema, updateProfileSchema } from './schemas.js';
import prisma from '../../lib/prisma.js';

export const profileRoutes: FastifyPluginAsync = async (fastify) => {
  // All profile routes require authentication
  fastify.addHook('onRequest', fastify.authenticate);

  // GET /api/devices/:deviceId/profiles - List profiles for a device
  fastify.get('/devices/:deviceId/profiles', async (request, reply) => {
    const userId = request.user.userId;
    const { deviceId } = request.params as { deviceId: string };

    // Verify device ownership
    const device = await prisma.device.findFirst({
      where: { id: deviceId, userId },
    });

    if (!device) {
      return reply.status(404).send({
        error: 'Device not found',
      });
    }

    const profiles = await prisma.samplingProfile.findMany({
      where: { deviceId },
      orderBy: { createdAt: 'desc' },
    });

    return reply.send({ profiles });
  });

  // POST /api/devices/:deviceId/profiles - Create profile
  fastify.post('/devices/:deviceId/profiles', async (request, reply) => {
    const userId = request.user.userId;
    const { deviceId } = request.params as { deviceId: string };
    const body = createProfileSchema.parse(request.body);

    // Verify device ownership
    const device = await prisma.device.findFirst({
      where: { id: deviceId, userId },
    });

    if (!device) {
      return reply.status(404).send({
        error: 'Device not found',
      });
    }

    // Check profile limit (10 per device)
    const profileCount = await prisma.samplingProfile.count({
      where: { deviceId },
    });

    if (profileCount >= 10) {
      return reply.status(400).send({
        error: 'Maximum profile limit reached (10 profiles per device)',
      });
    }

    const profile = await prisma.samplingProfile.create({
      data: {
        deviceId,
        label: body.label,
        sampleRateHz: body.sampleRateHz,
        sampleSizeBytes: body.sampleSizeBytes,
        metadata: body.metadata,
        isActive: body.isActive,
      },
    });

    return reply.status(201).send({ profile });
  });

  // GET /api/profiles/:id - Get profile details
  fastify.get('/profiles/:id', async (request, reply) => {
    const userId = request.user.userId;
    const { id } = request.params as { id: string };

    const profile = await prisma.samplingProfile.findFirst({
      where: {
        id,
        device: { userId },
      },
      include: {
        device: true,
      },
    });

    if (!profile) {
      return reply.status(404).send({
        error: 'Profile not found',
      });
    }

    return reply.send({ profile });
  });

  // PATCH /api/profiles/:id - Update profile
  fastify.patch('/profiles/:id', async (request, reply) => {
    const userId = request.user.userId;
    const { id } = request.params as { id: string };
    const body = updateProfileSchema.parse(request.body);

    // Verify ownership through device
    const existing = await prisma.samplingProfile.findFirst({
      where: {
        id,
        device: { userId },
      },
    });

    if (!existing) {
      return reply.status(404).send({
        error: 'Profile not found',
      });
    }

    const profile = await prisma.samplingProfile.update({
      where: { id },
      data: body,
    });

    return reply.send({ profile });
  });

  // DELETE /api/profiles/:id - Delete profile
  fastify.delete('/profiles/:id', async (request, reply) => {
    const userId = request.user.userId;
    const { id } = request.params as { id: string };

    // Verify ownership through device
    const existing = await prisma.samplingProfile.findFirst({
      where: {
        id,
        device: { userId },
      },
    });

    if (!existing) {
      return reply.status(404).send({
        error: 'Profile not found',
      });
    }

    await prisma.samplingProfile.delete({
      where: { id },
    });

    return reply.send({ success: true });
  });
};
