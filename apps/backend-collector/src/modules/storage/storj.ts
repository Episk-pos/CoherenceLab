/**
 * Storj integration module
 *
 * Handles uploading entropy chunks to Storj decentralized storage
 * Uses Storj uplink CLI or SDK
 *
 * NOTE: This is a skeleton implementation for MVP
 * In production, you would use the actual Storj SDK or CLI
 */

import { spawn } from 'child_process';
import { config } from '../../config/index.js';
import prisma from '../../lib/prisma.js';
import { stat, readFile } from 'fs/promises';
import { join } from 'path';

interface UploadResult {
  bucket: string;
  objectKey: string;
  sizeBytes: number;
}

/**
 * Upload a file to Storj using uplink CLI
 *
 * Command: uplink cp <local-path> sj://<bucket>/<object-key>
 *
 * @param localPath - Local file path to upload
 * @param objectKey - Destination object key in Storj bucket
 */
export async function uploadToStorj(localPath: string, objectKey: string): Promise<UploadResult> {
  const { accessGrant, bucket } = config.storj;

  if (!accessGrant) {
    throw new Error('STORJ_ACCESS_GRANT not configured');
  }

  const stats = await stat(localPath);
  const sizeBytes = stats.size;

  // Full Storj path
  const storjPath = `sj://${bucket}/${objectKey}`;

  console.log(`Uploading to Storj: ${localPath} → ${storjPath} (${(sizeBytes / 1024 / 1024 / 1024).toFixed(2)} GB)`);

  // Execute uplink CLI command
  // TODO: Replace with actual Storj SDK in production
  return new Promise((resolve, reject) => {
    const uplink = spawn('uplink', [
      'cp',
      '--access', accessGrant,
      localPath,
      storjPath,
    ]);

    let stdout = '';
    let stderr = '';

    uplink.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    uplink.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    uplink.on('close', (code) => {
      if (code === 0) {
        console.log(`Upload successful: ${objectKey}`);
        resolve({
          bucket,
          objectKey,
          sizeBytes,
        });
      } else {
        reject(new Error(`Storj upload failed (code ${code}): ${stderr}`));
      }
    });

    uplink.on('error', (error) => {
      reject(new Error(`Failed to spawn uplink CLI: ${error.message}`));
    });
  });
}

/**
 * Create a Storj chunk record in the database
 */
export async function createStorjChunkRecord(params: {
  bucket: string;
  objectKey: string;
  sizeBytes: number;
  minTimestamp: Date;
  maxTimestamp: Date;
  deviceIds: string[];
}): Promise<string> {
  const chunk = await prisma.storjChunk.create({
    data: {
      bucket: params.bucket,
      objectKey: params.objectKey,
      sizeBytes: params.sizeBytes,
      sampleCount: 0, // Will be updated when linking samples
      minTimestamp: params.minTimestamp,
      maxTimestamp: params.maxTimestamp,
      deviceIds: params.deviceIds,
      uploadedAt: new Date(),
      status: 'uploaded',
    },
  });

  return chunk.id;
}

/**
 * Link entropy samples to a Storj chunk
 * Updates samples with the chunk ID after archival
 */
export async function linkSamplesToChunk(
  chunkId: string,
  minTimestamp: Date,
  maxTimestamp: Date,
): Promise<number> {
  const result = await prisma.entropySample.updateMany({
    where: {
      timestamp: {
        gte: minTimestamp,
        lte: maxTimestamp,
      },
      storjChunkId: null, // Only link samples not yet archived
    },
    data: {
      storjChunkId: chunkId,
    },
  });

  // Update chunk sample count
  await prisma.storjChunk.update({
    where: { id: chunkId },
    data: { sampleCount: result.count },
  });

  return result.count;
}

/**
 * Generate object key for Storj based on timestamp
 * Pattern: coherencelab/chunks/YYYY/MM/DD/chunk_{uuid}.bin
 */
export function generateObjectKey(timestamp: Date, filename: string): string {
  const year = timestamp.getFullYear();
  const month = String(timestamp.getMonth() + 1).padStart(2, '0');
  const day = String(timestamp.getDate()).padStart(2, '0');

  return `coherencelab/chunks/${year}/${month}/${day}/${filename}`;
}

/**
 * Upload worker function
 * Processes pending chunks and uploads them to Storj
 *
 * This should be run as a background job (e.g., via cron or a separate worker process)
 */
export async function processUploadQueue(): Promise<void> {
  // TODO: Implement upload queue processing
  // 1. Get list of pending chunks
  // 2. For each chunk:
  //    - Determine timestamp range of samples in chunk
  //    - Upload to Storj
  //    - Create StorjChunk record
  //    - Link samples to chunk
  //    - Mark local file as uploaded
  //    - Cleanup old uploaded files

  console.log('Upload queue processing not yet implemented (MVP skeleton)');
}
