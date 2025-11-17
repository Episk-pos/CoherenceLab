/**
 * Rolling window maintenance for entropy_samples table
 *
 * Implements automatic pruning to maintain ~150GB database size
 * Uses partition-based deletion for efficiency
 *
 * Strategy:
 * 1. Check total size of entropy_samples table
 * 2. If > MAX_DB_SIZE_GB:
 *    - Find oldest samples that are archived (storjChunkId IS NOT NULL)
 *    - Delete in batches, oldest first
 *    - Respect minimum retention period (MIN_RETENTION_DAYS)
 * 3. Log maintenance operations
 * 4. Run VACUUM ANALYZE to reclaim space
 */

import prisma from '../../lib/prisma.js';
import { config } from '../../config/index.js';

const MAX_SIZE_BYTES = BigInt(config.maintenance.maxDbSizeGb) * BigInt(1024) * BigInt(1024) * BigInt(1024);
const MIN_RETENTION_MS = config.maintenance.minRetentionDays * 24 * 60 * 60 * 1000;
const BATCH_SIZE = 10000; // Delete in batches to avoid long locks

/**
 * Get current size of entropy_samples table in bytes
 */
async function getTableSize(): Promise<bigint> {
  const result = await prisma.$queryRaw<Array<{ size_bytes: bigint }>>`
    SELECT pg_total_relation_size('entropy_samples') as size_bytes
  `;

  return result[0]?.size_bytes || BigInt(0);
}

/**
 * Delete oldest archived samples in batches
 * Returns number of rows deleted
 */
async function deleteOldestBatch(beforeTimestamp: Date): Promise<number> {
  // Find oldest sample IDs that are archived
  const oldestSamples = await prisma.entropySample.findMany({
    where: {
      timestamp: {
        lt: beforeTimestamp,
      },
      storjChunkId: {
        not: null, // Only delete archived samples
      },
    },
    select: {
      id: true,
    },
    orderBy: {
      timestamp: 'asc',
    },
    take: BATCH_SIZE,
  });

  if (oldestSamples.length === 0) {
    return 0;
  }

  const ids = oldestSamples.map(s => s.id);

  // Delete batch
  const result = await prisma.entropySample.deleteMany({
    where: {
      id: {
        in: ids,
      },
    },
  });

  return result.count;
}

/**
 * Run rolling window maintenance
 * Returns true if cleanup was performed
 */
export async function runRollingWindowMaintenance(): Promise<boolean> {
  const startTime = Date.now();

  console.log('[Maintenance] Starting rolling window check...');

  // Get current table size
  const currentSize = await getTableSize();
  const currentSizeGB = Number(currentSize) / (1024 * 1024 * 1024);

  console.log(`[Maintenance] Current entropy_samples size: ${currentSizeGB.toFixed(2)} GB`);

  if (currentSize <= MAX_SIZE_BYTES) {
    console.log(`[Maintenance] Size within limit (${config.maintenance.maxDbSizeGb} GB). No cleanup needed.`);
    return false;
  }

  console.log(`[Maintenance] Size exceeds limit! Starting cleanup...`);

  // Calculate minimum retention timestamp
  const minRetentionDate = new Date(Date.now() - MIN_RETENTION_MS);

  let totalDeleted = 0;
  let batchCount = 0;

  // Delete in batches until we're under the limit or run out of old data
  while (true) {
    const deleted = await deleteOldestBatch(minRetentionDate);

    if (deleted === 0) {
      console.log('[Maintenance] No more old archived samples to delete');
      break;
    }

    totalDeleted += deleted;
    batchCount++;

    console.log(`[Maintenance] Deleted batch ${batchCount}: ${deleted} samples (total: ${totalDeleted})`);

    // Check size again
    const newSize = await getTableSize();
    const newSizeGB = Number(newSize) / (1024 * 1024 * 1024);

    console.log(`[Maintenance] New size: ${newSizeGB.toFixed(2)} GB`);

    if (newSize <= MAX_SIZE_BYTES) {
      console.log('[Maintenance] Size now within limit');
      break;
    }

    // Safety: don't delete more than 1M rows in one maintenance run
    if (totalDeleted >= 1000000) {
      console.log('[Maintenance] Safety limit reached (1M rows). Will continue in next run.');
      break;
    }
  }

  // Calculate bytes freed (approximate)
  const finalSize = await getTableSize();
  const bytesFreed = currentSize - finalSize;

  // Run VACUUM to reclaim space
  console.log('[Maintenance] Running VACUUM ANALYZE...');
  await prisma.$executeRaw`VACUUM ANALYZE entropy_samples`;

  const durationMs = Date.now() - startTime;

  // Log maintenance operation
  await prisma.maintenanceLog.create({
    data: {
      operationType: 'rolling_window_cleanup',
      targetTable: 'entropy_samples',
      details: {
        batches: batchCount,
        minRetentionDate: minRetentionDate.toISOString(),
      },
      rowsAffected: BigInt(totalDeleted),
      bytesFreed: bytesFreed,
      durationMs,
    },
  });

  console.log(`[Maintenance] Completed: deleted ${totalDeleted} samples, freed ${(Number(bytesFreed) / 1024 / 1024 / 1024).toFixed(2)} GB in ${(durationMs / 1000).toFixed(1)}s`);

  return true;
}

/**
 * Start maintenance scheduler
 * Runs maintenance at configured interval
 */
export function startMaintenanceScheduler(): void {
  const intervalMs = config.maintenance.intervalHours * 60 * 60 * 1000;

  console.log(`[Maintenance] Scheduler started (interval: ${config.maintenance.intervalHours}h)`);

  // Run immediately on startup
  runRollingWindowMaintenance().catch(err => {
    console.error('[Maintenance] Error in initial run:', err);
  });

  // Then run on interval
  setInterval(() => {
    runRollingWindowMaintenance().catch(err => {
      console.error('[Maintenance] Error in scheduled run:', err);
    });
  }, intervalMs);
}
