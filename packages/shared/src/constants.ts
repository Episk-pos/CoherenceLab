/**
 * Shared constants across CoherenceLab services
 */

export const DEFAULTS = {
  SAMPLE_RATE_HZ: 1.0,
  SAMPLE_SIZE_BYTES: 1024,
  MAX_DB_SIZE_GB: 150,
  STORJ_CHUNK_SIZE_BYTES: 4 * 1024 * 1024 * 1024, // 4GB
  MIN_RETENTION_DAYS: 7,
  MAINTENANCE_INTERVAL_MS: 60 * 60 * 1000, // 1 hour
} as const;

export const LIMITS = {
  MAX_DEVICES_PER_USER: 100,
  MAX_PROFILES_PER_DEVICE: 10,
  MAX_SAMPLE_SIZE_BYTES: 10 * 1024 * 1024, // 10MB per sample (safety limit)
  MAX_SAMPLE_RATE_HZ: 1000, // 1000 samples/sec max
  MIN_SAMPLE_RATE_HZ: 0.001, // 1 sample per 1000 sec min
} as const;

export const ANALYSIS_TESTS = {
  FREQUENCY: 'frequency',
  ENTROPY: 'entropy',
  RUNS: 'runs',
  AUTOCORRELATION: 'autocorrelation',
  CROSS_CORRELATION: 'cross_correlation',
  CHI_SQUARE: 'chi_square',
  SPECTRAL: 'spectral',
} as const;
