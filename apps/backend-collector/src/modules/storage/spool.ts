/**
 * Local spool file management for entropy samples
 *
 * Strategy:
 * - Append all incoming entropy bytes to a current.bin file
 * - When file reaches ~4GB, close it and move to pending queue
 * - Upload worker picks up pending files and uploads to Storj
 * - After successful upload, update database and cleanup local files
 */

import { createWriteStream, WriteStream } from 'fs';
import { mkdir, stat, rename, unlink, readdir } from 'fs/promises';
import { join } from 'path';
import { config } from '../../config/index.js';
import { existsSync } from 'fs';

const CHUNK_SIZE_BYTES = config.storj.chunkSizeGb * 1024 * 1024 * 1024;
const SPOOL_DIR = config.spool.directory;
const CURRENT_FILE = join(SPOOL_DIR, 'current.bin');
const PENDING_DIR = join(SPOOL_DIR, 'pending');
const UPLOADED_DIR = join(SPOOL_DIR, 'uploaded');

let currentStream: WriteStream | null = null;
let currentSizeBytes = 0;
let isInitialized = false;

/**
 * Initialize spool directories and resume current file if exists
 */
export async function initializeSpool(): Promise<void> {
  if (isInitialized) return;

  // Create directories
  await mkdir(SPOOL_DIR, { recursive: true });
  await mkdir(PENDING_DIR, { recursive: true });
  await mkdir(UPLOADED_DIR, { recursive: true });

  // Check if current file exists and get its size
  if (existsSync(CURRENT_FILE)) {
    const stats = await stat(CURRENT_FILE);
    currentSizeBytes = stats.size;

    // If current file is already >= chunk size, rotate it immediately
    if (currentSizeBytes >= CHUNK_SIZE_BYTES) {
      await rotateCurrentFile();
    } else {
      // Resume writing to existing file
      currentStream = createWriteStream(CURRENT_FILE, { flags: 'a' });
    }
  } else {
    // Create new current file
    currentStream = createWriteStream(CURRENT_FILE);
  }

  isInitialized = true;
  console.log(`Spool initialized: current size = ${(currentSizeBytes / 1024 / 1024).toFixed(2)} MB`);
}

/**
 * Append entropy data to current spool file
 */
export async function appendToSpool(deviceId: string, data: Buffer): Promise<void> {
  if (!isInitialized) {
    await initializeSpool();
  }

  if (!currentStream) {
    throw new Error('Spool stream not initialized');
  }

  // Write data
  return new Promise((resolve, reject) => {
    currentStream!.write(data, (err) => {
      if (err) {
        reject(err);
        return;
      }

      currentSizeBytes += data.length;

      // Check if we need to rotate
      if (currentSizeBytes >= CHUNK_SIZE_BYTES) {
        rotateCurrentFile()
          .then(() => resolve())
          .catch(reject);
      } else {
        resolve();
      }
    });
  });
}

/**
 * Rotate current file to pending queue
 */
async function rotateCurrentFile(): Promise<void> {
  if (currentStream) {
    // Close current stream
    await new Promise<void>((resolve, reject) => {
      currentStream!.end((err: Error | null) => {
        if (err) reject(err);
        else resolve();
      });
    });
    currentStream = null;
  }

  // Generate unique filename with timestamp
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const chunkId = `chunk_${timestamp}.bin`;
  const pendingPath = join(PENDING_DIR, chunkId);

  // Move current.bin to pending/
  await rename(CURRENT_FILE, pendingPath);

  console.log(`Rotated spool file: ${chunkId} (${(currentSizeBytes / 1024 / 1024 / 1024).toFixed(2)} GB)`);

  // Reset state and create new current file
  currentSizeBytes = 0;
  currentStream = createWriteStream(CURRENT_FILE);

  // Trigger upload worker (async, don't wait)
  // In production, this would be a separate process or queue
  // For MVP, we just log it
  console.log(`TODO: Trigger Storj upload for ${chunkId}`);
}

/**
 * Get list of pending chunks waiting for upload
 */
export async function getPendingChunks(): Promise<string[]> {
  try {
    const files = await readdir(PENDING_DIR);
    return files.filter(f => f.endsWith('.bin'));
  } catch (error) {
    return [];
  }
}

/**
 * Get total size of pending chunks
 */
export async function getPendingSize(): Promise<number> {
  const files = await getPendingChunks();
  let total = 0;

  for (const file of files) {
    const stats = await stat(join(PENDING_DIR, file));
    total += stats.size;
  }

  return total;
}

/**
 * Mark a chunk as uploaded and move to uploaded directory
 */
export async function markChunkUploaded(filename: string): Promise<void> {
  const pendingPath = join(PENDING_DIR, filename);
  const uploadedPath = join(UPLOADED_DIR, filename);

  await rename(pendingPath, uploadedPath);

  // In production, uploaded files would be deleted after a retention period (e.g., 24h)
  // For now, we keep them indefinitely
}

/**
 * Cleanup old uploaded files (older than 24 hours)
 */
export async function cleanupUploadedFiles(): Promise<void> {
  const files = await readdir(UPLOADED_DIR);
  const now = Date.now();
  const MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours

  for (const file of files) {
    const filePath = join(UPLOADED_DIR, file);
    const stats = await stat(filePath);

    if (now - stats.mtimeMs > MAX_AGE_MS) {
      await unlink(filePath);
      console.log(`Cleaned up old uploaded file: ${file}`);
    }
  }
}
