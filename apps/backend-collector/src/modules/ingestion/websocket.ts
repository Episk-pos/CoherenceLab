/**
 * WebSocket handler for real-time entropy sample ingestion
 *
 * Protocol:
 * 1. Client connects to /ws/entropy?token=<device_token>
 * 2. Server authenticates device token
 * 3. Client sends JSON messages with entropy samples
 * 4. Server validates, stores, and appends to spool file
 */

import { FastifyPluginAsync } from 'fastify';
import { SocketStream } from '@fastify/websocket';
import prisma from '../../lib/prisma.js';
import { EntropyStreamMessage } from '@coherencelab/shared';
import { appendToSpool } from '../storage/spool.js';

interface WebSocketData {
  deviceId: string;
  userId: string;
}

export const entropyWebSocket: FastifyPluginAsync = async (fastify) => {
  fastify.get('/ws/entropy', { websocket: true }, async (socket: SocketStream, request) => {
    let deviceData: WebSocketData | null = null;

    try {
      // Authenticate device via query parameter token
      const token = (request.query as any).token as string;

      if (!token) {
        socket.socket.send(JSON.stringify({
          type: 'error',
          message: 'Missing device token',
        }));
        socket.socket.close();
        return;
      }

      // Find device by token
      const device = await prisma.device.findUnique({
        where: { deviceToken: token },
        include: {
          samplingProfiles: {
            where: { isActive: true },
          },
        },
      });

      if (!device) {
        socket.socket.send(JSON.stringify({
          type: 'error',
          message: 'Invalid device token',
        }));
        socket.socket.close();
        return;
      }

      deviceData = {
        deviceId: device.id,
        userId: device.userId,
      };

      // Update last seen timestamp
      await prisma.device.update({
        where: { id: device.id },
        data: {
          lastSeenAt: new Date(),
          status: 'active',
        },
      });

      // Send authentication success
      socket.socket.send(JSON.stringify({
        type: 'auth_success',
        deviceId: device.id,
        profiles: device.samplingProfiles,
      }));

      fastify.log.info(`Device ${device.id} (${device.name}) connected`);

      // Handle incoming messages
      socket.socket.on('message', async (messageBuffer: Buffer) => {
        try {
          const messageStr = messageBuffer.toString('utf8');
          const message: EntropyStreamMessage = JSON.parse(messageStr);

          // Validate message structure
          if (!message.timestamp || !message.profileId || !message.bytes || message.sequence === undefined) {
            socket.socket.send(JSON.stringify({
              type: 'error',
              message: 'Invalid message format',
            }));
            return;
          }

          // Verify profile belongs to this device
          const profile = await prisma.samplingProfile.findFirst({
            where: {
              id: message.profileId,
              deviceId: device.id,
              isActive: true,
            },
          });

          if (!profile) {
            socket.socket.send(JSON.stringify({
              type: 'error',
              message: 'Invalid or inactive profile',
            }));
            return;
          }

          // Decode base64 sample data
          const sampleData = Buffer.from(message.bytes, 'base64');
          const byteLength = sampleData.length;

          // Validate sample size matches profile (with some tolerance)
          const expectedSize = profile.sampleSizeBytes;
          if (byteLength < expectedSize * 0.9 || byteLength > expectedSize * 1.1) {
            socket.socket.send(JSON.stringify({
              type: 'warning',
              message: `Sample size ${byteLength} bytes differs from profile ${expectedSize} bytes`,
            }));
          }

          // Store sample in database
          const sample = await prisma.entropySample.create({
            data: {
              deviceId: device.id,
              profileId: message.profileId,
              timestamp: new Date(message.timestamp),
              sequence: BigInt(message.sequence),
              byteLength,
              sampleData,
              // storjChunkId will be set later when uploaded
            },
          });

          // Append to spool file for Storj archival
          await appendToSpool(device.id, sampleData);

          // Send acknowledgment
          socket.socket.send(JSON.stringify({
            type: 'ack',
            sampleId: sample.id,
            sequence: message.sequence,
          }));

          // Log in development mode (truncated)
          if (process.env.NODE_ENV === 'development') {
            fastify.log.debug(`Sample received: device=${device.id}, seq=${message.sequence}, bytes=${byteLength}`);
          }

        } catch (error) {
          fastify.log.error('Error processing entropy sample:', error);
          socket.socket.send(JSON.stringify({
            type: 'error',
            message: 'Failed to process sample',
          }));
        }
      });

      // Handle disconnection
      socket.socket.on('close', async () => {
        if (deviceData) {
          await prisma.device.update({
            where: { id: deviceData.deviceId },
            data: { lastSeenAt: new Date() },
          });
          fastify.log.info(`Device ${deviceData.deviceId} disconnected`);
        }
      });

      socket.socket.on('error', (error) => {
        fastify.log.error(`WebSocket error for device ${deviceData?.deviceId}:`, error);
      });

    } catch (error) {
      fastify.log.error('WebSocket connection error:', error);
      socket.socket.send(JSON.stringify({
        type: 'error',
        message: 'Internal server error',
      }));
      socket.socket.close();
    }
  });
};
