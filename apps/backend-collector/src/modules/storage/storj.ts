/**
 * Storj integration module
 *
 * Handles uploading entropy chunks to Storj decentralized storage
 * Supports sidecar metadata files for long-term catalog reconstruction
 * Uses Storj uplink CLI or SDK
 *
 * NOTE: This is a skeleton implementation for MVP
 * In production, you would use the actual Storj SDK or CLI
 */

import { spawn } from 'child_process';
import { config } from '../../config/index.js';
import prisma from '../../lib/prisma.js';
import { stat, readFile, writeFile, unlink } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';

interface UploadResult {
  bucket: string;
  objectKey: string;
  sizeBytes: number;
}

/**
 * Metadata stored in sidecar .meta.json files
 * Allows reconstruction of the chunk catalog without querying the database
 */
interface ChunkMetadata {
  chunkId: string;
  bucket: string;
  objectKey: string;
  sizeBytes: number;
  byteCount: number;
  sampleCount: number;
  minTimestamp: string; // ISO 8601
  maxTimestamp: string; // ISO 8601
  deviceIds: string[];
  uploadedAt: string; // ISO 8601
  version: string; // Metadata schema version
  // Optional basic statistics
  basicStats?: {
    entropyEstimate?: number;
    onesFraction?: number;
  };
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
 * Create and upload sidecar metadata file to Storj
 * The metadata file allows catalog reconstruction without database access
 */
export async function uploadMetadataSidecar(
  metadata: ChunkMetadata
): Promise<void> {
  const { accessGrant, bucket } = config.storj;

  if (!accessGrant) {
    console.warn('STORJ_ACCESS_GRANT not configured, skipping metadata upload');
    return;
  }

  // Create temporary metadata file
  const metadataPath = join(tmpdir(), `${metadata.chunkId}.meta.json`);
  await writeFile(metadataPath, JSON.stringify(metadata, null, 2), 'utf-8');

  try {
    // Generate metadata object key (same path as chunk, but with .meta.json extension)
    const metadataKey = metadata.objectKey + '.meta.json';
    const storjPath = `sj://${bucket}/${metadataKey}`;

    console.log(`Uploading metadata sidecar: ${metadataKey}`);

    // Upload metadata to Storj
    await new Promise<void>((resolve, reject) => {
      const uplink = spawn('uplink', [
        'cp',
        '--access', accessGrant,
        metadataPath,
        storjPath,
      ]);

      let stderr = '';

      uplink.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      uplink.on('close', (code) => {
        if (code === 0) {
          console.log(`Metadata sidecar uploaded: ${metadataKey}`);
          resolve();
        } else {
          reject(new Error(`Metadata upload failed (code ${code}): ${stderr}`));
        }
      });

      uplink.on('error', (error) => {
        reject(new Error(`Failed to spawn uplink CLI: ${error.message}`));
      });
    });
  } finally {
    // Clean up temporary file
    await unlink(metadataPath).catch(() => {
      // Ignore errors
    });
  }
}

/**
 * Download and parse metadata sidecar from Storj
 */
export async function downloadMetadataSidecar(
  objectKey: string
): Promise<ChunkMetadata | null> {
  const { accessGrant, bucket } = config.storj;

  if (!accessGrant) {
    throw new Error('STORJ_ACCESS_GRANT not configured');
  }

  const metadataKey = objectKey + '.meta.json';
  const storjPath = `sj://${bucket}/${metadataKey}`;
  const localPath = join(tmpdir(), `download_${Date.now()}.meta.json`);

  try {
    // Download metadata from Storj
    await new Promise<void>((resolve, reject) => {
      const uplink = spawn('uplink', [
        'cp',
        '--access', accessGrant,
        storjPath,
        localPath,
      ]);

      let stderr = '';

      uplink.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      uplink.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Metadata download failed (code ${code}): ${stderr}`));
        }
      });

      uplink.on('error', (error) => {
        reject(new Error(`Failed to spawn uplink CLI: ${error.message}`));
      });
    });

    // Read and parse metadata
    const content = await readFile(localPath, 'utf-8');
    return JSON.parse(content) as ChunkMetadata;
  } catch (error) {
    console.error(`Failed to download metadata for ${objectKey}:`, error);
    return null;
  } finally {
    // Clean up temporary file
    await unlink(localPath).catch(() => {
      // Ignore errors
    });
  }
}

/**
 * Download raw chunk data from Storj
 * Used for re-analysis of archived data
 */
export async function downloadChunkFromStorj(
  objectKey: string,
  destinationPath: string
): Promise<void> {
  const { accessGrant, bucket } = config.storj;

  if (!accessGrant) {
    throw new Error('STORJ_ACCESS_GRANT not configured');
  }

  const storjPath = `sj://${bucket}/${objectKey}`;

  console.log(`Downloading chunk from Storj: ${objectKey}`);

  return new Promise<void>((resolve, reject) => {
    const uplink = spawn('uplink', [
      'cp',
      '--access', accessGrant,
      storjPath,
      destinationPath,
    ]);

    let stderr = '';

    uplink.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    uplink.on('close', (code) => {
      if (code === 0) {
        console.log(`Chunk downloaded: ${objectKey}`);
        resolve();
      } else {
        reject(new Error(`Chunk download failed (code ${code}): ${stderr}`));
      }
    });

    uplink.on('error', (error) => {
      reject(new Error(`Failed to spawn uplink CLI: ${error.message}`));
    });
  });
}

/**
 * Reconstruct chunk catalog from Storj metadata sidecars
 * Useful for disaster recovery or migrating to a new database
 */
export async function reconstructCatalogFromStorj(): Promise<ChunkMetadata[]> {
  // TODO: Implement full catalog reconstruction
  // This would require listing all .meta.json files in the bucket
  // and importing them into the database

  console.warn('Catalog reconstruction not yet implemented');
  return [];
}

/**
 * Create a Storj chunk record in the database
 * Now includes byteCount field
 */
export async function createStorjChunkRecord(params: {
  bucket: string;
  objectKey: string;
  sizeBytes: number;
  byteCount: number;
  minTimestamp: Date;
  maxTimestamp: Date;
  deviceIds: string[];
  sampleCount?: number;
}): Promise<string> {
  const chunk = await prisma.storjChunk.create({
    data: {
      bucket: params.bucket,
      objectKey: params.objectKey,
      sizeBytes: params.sizeBytes,
      byteCount: params.byteCount,
      sampleCount: params.sampleCount || 0, // Will be updated when linking samples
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
