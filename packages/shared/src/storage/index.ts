/**
 * Storage Abstraction Layer
 *
 * Exports storage providers and types for entropy chunk storage.
 * MVP uses Supabase Storage, with Storj as future upgrade path.
 */

export * from './types';
export { SupabaseStorageProvider } from './supabase-provider';
export { StorjStorageProvider } from './storj-provider';

import type { StorageProvider } from './types';
import { SupabaseStorageProvider } from './supabase-provider';
import { StorjStorageProvider } from './storj-provider';
import type { SupabaseClient } from '@supabase/supabase-js';

export type StorageProviderType = 'supabase' | 'storj';

export interface StorageConfig {
  provider: StorageProviderType;
  supabase?: {
    client: SupabaseClient;
    bucket?: string;
  };
  storj?: {
    accessKey: string;
    secretKey: string;
    bucket: string;
    endpoint?: string;
  };
}

/**
 * Create a storage provider based on configuration
 */
export function createStorageProvider(config: StorageConfig): StorageProvider {
  switch (config.provider) {
    case 'supabase':
      if (!config.supabase?.client) {
        throw new Error('Supabase client required for supabase provider');
      }
      return new SupabaseStorageProvider(
        config.supabase.client,
        config.supabase.bucket
      );

    case 'storj':
      if (!config.storj) {
        throw new Error('Storj config required for storj provider');
      }
      return new StorjStorageProvider(config.storj);

    default:
      throw new Error(`Unknown storage provider: ${config.provider}`);
  }
}

/**
 * Generate storage key for entropy chunk
 * Format: {device_id}/{year}/{month}/{day}/{timestamp}_{sequence}.bin
 */
export function generateStorageKey(
  deviceId: string,
  timestamp: Date,
  sequence: number
): string {
  const year = timestamp.getUTCFullYear();
  const month = String(timestamp.getUTCMonth() + 1).padStart(2, '0');
  const day = String(timestamp.getUTCDate()).padStart(2, '0');
  const ts = timestamp.toISOString().replace(/[:.]/g, '-');

  return `${deviceId}/${year}/${month}/${day}/${ts}_${sequence}.bin`;
}
