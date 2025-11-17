/**
 * Statistics Service
 *
 * Computes and persists long-term statistical metrics for entropy data
 * These statistics outlive the rolling window and enable historical analysis
 */

import prisma from '../../lib/prisma.js';
import { readFile } from 'fs/promises';

/**
 * Compute basic statistics from raw entropy bytes
 * Used for chunk analysis and device timeslice stats
 */
export function computeBasicStats(data: Buffer): {
  entropyEstimate: number;
  onesFraction: number;
  byteCount: number;
} {
  if (data.length === 0) {
    return { entropyEstimate: 0, onesFraction: 0, byteCount: 0 };
  }

  // Count bit frequencies
  let ones = 0;
  let totalBits = 0;

  for (let i = 0; i < data.length; i++) {
    const byte = data[i];
    for (let bit = 0; bit < 8; bit++) {
      if ((byte >> bit) & 1) {
        ones++;
      }
      totalBits++;
    }
  }

  const zeros = totalBits - ones;
  const onesFraction = ones / totalBits;
  const zerosFraction = zeros / totalBits;

  // Shannon entropy (bit level)
  let entropy = 0;
  if (onesFraction > 0) {
    entropy -= onesFraction * Math.log2(onesFraction);
  }
  if (zerosFraction > 0) {
    entropy -= zerosFraction * Math.log2(zerosFraction);
  }

  return {
    entropyEstimate: entropy,
    onesFraction,
    byteCount: data.length,
  };
}

/**
 * Create chunk analysis record after a chunk is uploaded to Storj
 * This provides high-level statistics about the chunk
 */
export async function createChunkAnalysis(params: {
  chunkId: string;
  data: Buffer;
}): Promise<void> {
  const { chunkId, data } = params;

  // Compute basic stats
  const basicStats = computeBasicStats(data);

  // Run quick statistical tests
  const tests = {
    entropy: basicStats.entropyEstimate,
    uniformity: Math.abs(basicStats.onesFraction - 0.5), // Deviation from perfect uniformity
    size: {
      bytes: data.length,
      megabytes: data.length / (1024 * 1024),
    },
  };

  const metrics = {
    ...basicStats,
    timestamp: new Date().toISOString(),
  };

  // Store in database
  await prisma.chunkAnalysis.create({
    data: {
      chunkId,
      tests,
      metrics,
    },
  });

  console.log(`[Stats] Chunk analysis created for ${chunkId}`);
}

/**
 * Create device timeslice statistics
 * Aggregates device data over time buckets (e.g., hourly, daily)
 */
export async function createDeviceTimesliceStats(params: {
  deviceId: string;
  bucketStart: Date;
  bucketEnd: Date;
  samples: Array<{ timestamp: Date; sampleData: Buffer }>;
}): Promise<void> {
  const { deviceId, bucketStart, bucketEnd, samples } = params;

  if (samples.length === 0) {
    return; // No data for this timeslice
  }

  // Concatenate all sample data
  const allData = Buffer.concat(samples.map(s => s.sampleData));

  // Compute statistics
  const basicStats = computeBasicStats(allData);

  // Simple uniformity chi-square test
  const expectedOnes = basicStats.byteCount * 8 / 2;
  const actualOnes = basicStats.onesFraction * basicStats.byteCount * 8;
  const chiSquare = Math.pow(actualOnes - expectedOnes, 2) / expectedOnes;

  const uniformityChiSquare = {
    statistic: chiSquare,
    degreesOfFreedom: 1,
    // Approximate p-value (for df=1, critical value ~3.84 for p=0.05)
    significant: chiSquare > 3.84,
  };

  // Store in database
  await prisma.deviceTimesliceStats.create({
    data: {
      deviceId,
      bucketStart,
      bucketEnd,
      sampleCount: BigInt(samples.length),
      byteCount: BigInt(basicStats.byteCount),
      entropyEstimate: basicStats.entropyEstimate,
      uniformityChiSquare,
      runsTest: null, // Can be computed if needed
      autocorrelation: null, // Can be computed if needed
      extra: {},
    },
  });

  console.log(`[Stats] Device timeslice stats created for ${deviceId}: ${bucketStart.toISOString()} - ${bucketEnd.toISOString()}`);
}

/**
 * Create coherence statistics between two devices
 * Measures cross-correlation for a given time window
 */
export async function createCoherenceStats(params: {
  deviceAId: string;
  deviceBId: string;
  bucketStart: Date;
  bucketEnd: Date;
  samplesA: Array<{ timestamp: Date; sampleData: Buffer }>;
  samplesB: Array<{ timestamp: Date; sampleData: Buffer }>;
}): Promise<void> {
  const { deviceAId, deviceBId, bucketStart, bucketEnd, samplesA, samplesB } = params;

  if (samplesA.length === 0 || samplesB.length === 0) {
    return; // Need data from both devices
  }

  // Concatenate samples
  const dataA = Buffer.concat(samplesA.map(s => s.sampleData));
  const dataB = Buffer.concat(samplesB.map(s => s.sampleData));

  // Use minimum length for correlation
  const minLength = Math.min(dataA.length, dataB.length);
  const trimmedA = dataA.slice(0, minLength);
  const trimmedB = dataB.slice(0, minLength);

  // Compute simple byte-wise correlation
  let sumProduct = 0;
  let sumA = 0;
  let sumB = 0;
  let sumA2 = 0;
  let sumB2 = 0;

  for (let i = 0; i < minLength; i++) {
    const a = trimmedA[i];
    const b = trimmedB[i];

    sumProduct += a * b;
    sumA += a;
    sumB += b;
    sumA2 += a * a;
    sumB2 += b * b;
  }

  const n = minLength;
  const numerator = n * sumProduct - sumA * sumB;
  const denominatorA = Math.sqrt(n * sumA2 - sumA * sumA);
  const denominatorB = Math.sqrt(n * sumB2 - sumB * sumB);

  const correlation = denominatorA * denominatorB !== 0
    ? numerator / (denominatorA * denominatorB)
    : 0;

  const correlationMetrics = {
    pearsonCorrelation: correlation,
    sampleCount: n,
    deviceA: {
      mean: sumA / n,
      stdDev: Math.sqrt(sumA2 / n - Math.pow(sumA / n, 2)),
    },
    deviceB: {
      mean: sumB / n,
      stdDev: Math.sqrt(sumB2 / n - Math.pow(sumB / n, 2)),
    },
  };

  // Store in database
  await prisma.coherenceStats.create({
    data: {
      bucketStart,
      bucketEnd,
      deviceAId,
      deviceBId,
      correlationMetrics,
      tests: {},
    },
  });

  console.log(`[Stats] Coherence stats created: ${deviceAId} ↔ ${deviceBId}, correlation=${correlation.toFixed(6)}`);
}

/**
 * Process a completed chunk and generate all statistics
 * Called after chunk is uploaded to Storj
 */
export async function processChunkStatistics(chunkId: string): Promise<void> {
  console.log(`[Stats] Processing statistics for chunk ${chunkId}`);

  // Fetch chunk details
  const chunk = await prisma.storjChunk.findUnique({
    where: { id: chunkId },
    include: {
      entropySamples: {
        include: {
          device: true,
        },
      },
    },
  });

  if (!chunk || chunk.entropySamples.length === 0) {
    console.warn(`[Stats] No samples found for chunk ${chunkId}`);
    return;
  }

  // 1. Create chunk-level analysis
  const allData = Buffer.concat(chunk.entropySamples.map(s => s.sampleData));
  await createChunkAnalysis({
    chunkId,
    data: allData,
  });

  // 2. Create device timeslice stats (bucket = chunk time range)
  const deviceGroups = new Map<string, typeof chunk.entropySamples>();

  for (const sample of chunk.entropySamples) {
    if (!deviceGroups.has(sample.deviceId)) {
      deviceGroups.set(sample.deviceId, []);
    }
    deviceGroups.get(sample.deviceId)!.push(sample);
  }

  for (const [deviceId, samples] of deviceGroups.entries()) {
    await createDeviceTimesliceStats({
      deviceId,
      bucketStart: chunk.minTimestamp,
      bucketEnd: chunk.maxTimestamp,
      samples: samples.map(s => ({
        timestamp: s.timestamp,
        sampleData: s.sampleData,
      })),
    });
  }

  // 3. Create coherence stats for device pairs
  const deviceIds = Array.from(deviceGroups.keys());

  for (let i = 0; i < deviceIds.length; i++) {
    for (let j = i + 1; j < deviceIds.length; j++) {
      const deviceAId = deviceIds[i];
      const deviceBId = deviceIds[j];

      const samplesA = deviceGroups.get(deviceAId)!;
      const samplesB = deviceGroups.get(deviceBId)!;

      await createCoherenceStats({
        deviceAId,
        deviceBId,
        bucketStart: chunk.minTimestamp,
        bucketEnd: chunk.maxTimestamp,
        samplesA: samplesA.map(s => ({
          timestamp: s.timestamp,
          sampleData: s.sampleData,
        })),
        samplesB: samplesB.map(s => ({
          timestamp: s.timestamp,
          sampleData: s.sampleData,
        })),
      });
    }
  }

  console.log(`[Stats] Completed statistics processing for chunk ${chunkId}`);
}
