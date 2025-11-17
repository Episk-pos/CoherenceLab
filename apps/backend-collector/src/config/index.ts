/**
 * Configuration management for Backend Collector
 * Loads and validates environment variables
 */

import { config as loadEnv } from 'dotenv';
import { resolve } from 'path';

// Load .env from repo root
loadEnv({ path: resolve(process.cwd(), '../../.env') });

interface Config {
  port: number;
  nodeEnv: string;
  databaseUrl: string;
  jwt: {
    secret: string;
    expiresIn: string;
  };
  cors: {
    origin: string;
  };
  storj: {
    accessGrant: string;
    bucket: string;
    chunkSizeGb: number;
  };
  spool: {
    directory: string;
  };
  maintenance: {
    maxDbSizeGb: number;
    minRetentionDays: number;
    intervalHours: number;
  };
  analyzer: {
    url: string;
    apiKey: string;
  };
}

function getEnv(key: string, defaultValue?: string): string {
  const value = process.env[key] || defaultValue;
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function getEnvNumber(key: string, defaultValue?: number): number {
  const value = process.env[key];
  if (value) {
    const num = parseFloat(value);
    if (isNaN(num)) {
      throw new Error(`Invalid number for environment variable ${key}: ${value}`);
    }
    return num;
  }
  if (defaultValue !== undefined) {
    return defaultValue;
  }
  throw new Error(`Missing required environment variable: ${key}`);
}

export const config: Config = {
  port: getEnvNumber('PORT', 3000),
  nodeEnv: getEnv('NODE_ENV', 'development'),
  databaseUrl: getEnv('DATABASE_URL'),
  jwt: {
    secret: getEnv('JWT_SECRET'),
    expiresIn: getEnv('JWT_EXPIRES_IN', '7d'),
  },
  cors: {
    origin: getEnv('CORS_ORIGIN', 'http://localhost:5173'),
  },
  storj: {
    accessGrant: getEnv('STORJ_ACCESS_GRANT', ''),
    bucket: getEnv('STORJ_BUCKET', 'coherencelab-entropy'),
    chunkSizeGb: getEnvNumber('STORJ_CHUNK_SIZE_GB', 4),
  },
  spool: {
    directory: getEnv('SPOOL_DIRECTORY', './spool'),
  },
  maintenance: {
    maxDbSizeGb: getEnvNumber('MAX_DB_SIZE_GB', 150),
    minRetentionDays: getEnvNumber('MIN_RETENTION_DAYS', 7),
    intervalHours: getEnvNumber('MAINTENANCE_INTERVAL_HOURS', 1),
  },
  analyzer: {
    url: getEnv('ANALYZER_URL', 'http://localhost:8000'),
    apiKey: getEnv('ANALYZER_API_KEY', ''),
  },
};

export const isDevelopment = config.nodeEnv === 'development';
export const isProduction = config.nodeEnv === 'production';
