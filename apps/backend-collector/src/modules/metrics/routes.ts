/**
 * Long-term metrics API routes
 *
 * Provides access to historical statistical data that persists beyond the rolling window
 * Enables long-term analysis without requiring raw entropy samples
 */

import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import prisma from '../../lib/prisma.js';

// Query parameter schemas
const timeRangeSchema = z.object({
  from: z.string().datetime(),
  to: z.string().datetime(),
});

const deviceMetricsQuerySchema = timeRangeSchema.extend({
  limit: z.string().optional().transform(v => v ? parseInt(v, 10) : 1000),
});

const coherenceMetricsQuerySchema = timeRangeSchema.extend({
  deviceA: z.string().uuid(),
  deviceB: z.string().uuid(),
  limit: z.string().optional().transform(v => v ? parseInt(v, 10) : 1000),
});

export const metricsRoutes: FastifyPluginAsync = async (fastify) => {
  // All metrics routes require authentication
  fastify.addHook('onRequest', fastify.authenticate);

  /**
   * GET /api/metrics/device/:id
   * Get historical timeslice statistics for a specific device
   */
  fastify.get('/device/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const query = deviceMetricsQuerySchema.parse(request.query);

    // Verify device ownership
    const device = await prisma.device.findFirst({
      where: {
        id,
        userId: request.user.userId,
      },
    });

    if (!device) {
      return reply.status(404).send({
        error: 'Device not found',
      });
    }

    // Fetch timeslice stats
    const stats = await prisma.deviceTimesliceStats.findMany({
      where: {
        deviceId: id,
        bucketStart: {
          gte: new Date(query.from),
        },
        bucketEnd: {
          lte: new Date(query.to),
        },
      },
      orderBy: {
        bucketStart: 'asc',
      },
      take: query.limit,
    });

    return reply.send({
      deviceId: id,
      deviceName: device.name,
      timeRange: {
        from: query.from,
        to: query.to,
      },
      stats: stats.map(s => ({
        id: s.id,
        bucketStart: s.bucketStart,
        bucketEnd: s.bucketEnd,
        sampleCount: s.sampleCount.toString(),
        byteCount: s.byteCount.toString(),
        entropyEstimate: s.entropyEstimate,
        uniformityChiSquare: s.uniformityChiSquare,
        runsTest: s.runsTest,
        autocorrelation: s.autocorrelation,
        extra: s.extra,
        createdAt: s.createdAt,
      })),
    });
  });

  /**
   * GET /api/metrics/coherence
   * Get cross-device coherence statistics
   */
  fastify.get('/coherence', async (request, reply) => {
    const query = coherenceMetricsQuerySchema.parse(request.query);

    // Verify both devices belong to user
    const devices = await prisma.device.findMany({
      where: {
        id: {
          in: [query.deviceA, query.deviceB],
        },
        userId: request.user.userId,
      },
    });

    if (devices.length !== 2) {
      return reply.status(404).send({
        error: 'One or both devices not found',
      });
    }

    // Fetch coherence stats (order-independent)
    const stats = await prisma.coherenceStats.findMany({
      where: {
        OR: [
          {
            deviceAId: query.deviceA,
            deviceBId: query.deviceB,
          },
          {
            deviceAId: query.deviceB,
            deviceBId: query.deviceA,
          },
        ],
        bucketStart: {
          gte: new Date(query.from),
        },
        bucketEnd: {
          lte: new Date(query.to),
        },
      },
      orderBy: {
        bucketStart: 'asc',
      },
      take: query.limit,
    });

    return reply.send({
      deviceA: devices.find(d => d.id === query.deviceA),
      deviceB: devices.find(d => d.id === query.deviceB),
      timeRange: {
        from: query.from,
        to: query.to,
      },
      stats: stats.map(s => ({
        id: s.id,
        bucketStart: s.bucketStart,
        bucketEnd: s.bucketEnd,
        deviceAId: s.deviceAId,
        deviceBId: s.deviceBId,
        correlationMetrics: s.correlationMetrics,
        tests: s.tests,
        createdAt: s.createdAt,
      })),
    });
  });

  /**
   * GET /api/metrics/chunks
   * Get chunk analysis results for a time range
   */
  fastify.get('/chunks', async (request, reply) => {
    const query = timeRangeSchema.parse(request.query);

    // Find chunks in the time range
    const chunks = await prisma.storjChunk.findMany({
      where: {
        minTimestamp: {
          gte: new Date(query.from),
        },
        maxTimestamp: {
          lte: new Date(query.to),
        },
      },
      include: {
        chunkAnalyses: true,
      },
      orderBy: {
        minTimestamp: 'asc',
      },
      take: 100,
    });

    return reply.send({
      timeRange: {
        from: query.from,
        to: query.to,
      },
      chunks: chunks.map(c => ({
        id: c.id,
        objectKey: c.objectKey,
        sizeBytes: c.sizeBytes.toString(),
        byteCount: c.byteCount.toString(),
        sampleCount: c.sampleCount,
        minTimestamp: c.minTimestamp,
        maxTimestamp: c.maxTimestamp,
        deviceIds: c.deviceIds,
        uploadedAt: c.uploadedAt,
        analysis: c.chunkAnalyses.length > 0 ? c.chunkAnalyses[0] : null,
      })),
    });
  });

  /**
   * GET /api/metrics/device/:id/summary
   * Get aggregated summary statistics for a device
   */
  fastify.get('/device/:id/summary', async (request, reply) => {
    const { id } = request.params as { id: string };
    const query = timeRangeSchema.parse(request.query);

    // Verify device ownership
    const device = await prisma.device.findFirst({
      where: {
        id,
        userId: request.user.userId,
      },
    });

    if (!device) {
      return reply.status(404).send({
        error: 'Device not found',
      });
    }

    // Fetch all stats in range
    const stats = await prisma.deviceTimesliceStats.findMany({
      where: {
        deviceId: id,
        bucketStart: {
          gte: new Date(query.from),
        },
        bucketEnd: {
          lte: new Date(query.to),
        },
      },
    });

    if (stats.length === 0) {
      return reply.send({
        deviceId: id,
        deviceName: device.name,
        timeRange: {
          from: query.from,
          to: query.to,
        },
        summary: null,
      });
    }

    // Compute aggregates
    const totalSamples = stats.reduce((sum, s) => sum + Number(s.sampleCount), 0);
    const totalBytes = stats.reduce((sum, s) => sum + Number(s.byteCount), 0);
    const avgEntropy = stats
      .filter(s => s.entropyEstimate !== null)
      .reduce((sum, s, _, arr) => sum + (s.entropyEstimate! / arr.length), 0);

    return reply.send({
      deviceId: id,
      deviceName: device.name,
      timeRange: {
        from: query.from,
        to: query.to,
      },
      summary: {
        timesliceCount: stats.length,
        totalSamples,
        totalBytes,
        averageEntropy: avgEntropy,
        firstTimestamp: stats[0].bucketStart,
        lastTimestamp: stats[stats.length - 1].bucketEnd,
      },
    });
  });

  /**
   * GET /api/metrics/global/summary
   * Get system-wide summary statistics
   */
  fastify.get('/global/summary', async (request, reply) => {
    const query = timeRangeSchema.parse(request.query);

    const [deviceStats, coherenceStats, chunkStats] = await Promise.all([
      prisma.deviceTimesliceStats.count({
        where: {
          bucketStart: {
            gte: new Date(query.from),
          },
          bucketEnd: {
            lte: new Date(query.to),
          },
        },
      }),
      prisma.coherenceStats.count({
        where: {
          bucketStart: {
            gte: new Date(query.from),
          },
          bucketEnd: {
            lte: new Date(query.to),
          },
        },
      }),
      prisma.storjChunk.count({
        where: {
          minTimestamp: {
            gte: new Date(query.from),
          },
          maxTimestamp: {
            lte: new Date(query.to),
          },
        },
      }),
    ]);

    return reply.send({
      timeRange: {
        from: query.from,
        to: query.to,
      },
      summary: {
        deviceTimeslices: deviceStats,
        coherenceMeasurements: coherenceStats,
        archivedChunks: chunkStats,
      },
    });
  });
};
