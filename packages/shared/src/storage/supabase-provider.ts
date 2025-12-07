/**
 * Supabase Storage Provider
 *
 * Implementation of StorageProvider interface for Supabase Storage.
 * Used as the default provider for MVP.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { StorageProvider, UploadResult, DownloadResult } from './types';

// Simple SHA-256 hash for checksum (works in both Node and browser)
async function computeChecksum(data: Uint8Array): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

export class SupabaseStorageProvider implements StorageProvider {
  readonly name = 'supabase' as const;
  private bucket: string;
  private supabase: SupabaseClient;

  constructor(supabase: SupabaseClient, bucket = 'entropy-chunks') {
    this.supabase = supabase;
    this.bucket = bucket;
  }

  async upload(key: string, data: Uint8Array): Promise<UploadResult> {
    try {
      const checksum = await computeChecksum(data);

      const { error } = await this.supabase.storage
        .from(this.bucket)
        .upload(key, data, {
          contentType: 'application/octet-stream',
          upsert: false,
        });

      if (error) {
        return {
          success: false,
          storage_key: key,
          byte_size: 0,
          checksum: '',
          error: error.message,
        };
      }

      return {
        success: true,
        storage_key: key,
        byte_size: data.length,
        checksum,
      };
    } catch (error) {
      return {
        success: false,
        storage_key: key,
        byte_size: 0,
        checksum: '',
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async download(key: string): Promise<DownloadResult> {
    try {
      const { data, error } = await this.supabase.storage
        .from(this.bucket)
        .download(key);

      if (error || !data) {
        return {
          success: false,
          error: error?.message ?? 'Download failed',
        };
      }

      const arrayBuffer = await data.arrayBuffer();
      return {
        success: true,
        data: new Uint8Array(arrayBuffer),
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async delete(key: string): Promise<boolean> {
    try {
      const { error } = await this.supabase.storage
        .from(this.bucket)
        .remove([key]);

      return !error;
    } catch {
      return false;
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      // Try to get file metadata by listing with exact path
      const pathParts = key.split('/');
      const fileName = pathParts.pop() ?? '';
      const folder = pathParts.join('/');

      const { data, error } = await this.supabase.storage
        .from(this.bucket)
        .list(folder, {
          search: fileName,
          limit: 1,
        });

      if (error) return false;
      return data?.some(f => f.name === fileName) ?? false;
    } catch {
      return false;
    }
  }

  async getSignedUrl(key: string, expiresIn: number): Promise<string> {
    const { data, error } = await this.supabase.storage
      .from(this.bucket)
      .createSignedUrl(key, expiresIn);

    if (error || !data?.signedUrl) {
      throw new Error(error?.message ?? 'Failed to create signed URL');
    }

    return data.signedUrl;
  }
}
