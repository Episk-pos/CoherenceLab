/**
 * Storage abstraction layer types
 *
 * Provides a provider-agnostic interface for object storage.
 * Supports Supabase Storage (MVP) with future Storj upgrade path.
 */

export interface StorageChunk {
  id: string;
  device_id: string;
  start_time: Date;
  end_time: Date;
  sample_count: number;
  byte_size: number;
  storage_key: string;
  storage_provider: 'supabase' | 'storj';
  checksum: string;
  created_at: Date;
}

export interface UploadResult {
  success: boolean;
  storage_key: string;
  byte_size: number;
  checksum: string;
  error?: string;
}

export interface DownloadResult {
  success: boolean;
  data?: Uint8Array;
  error?: string;
}

export interface StorageProvider {
  readonly name: 'supabase' | 'storj';

  /**
   * Upload data to storage
   * @param key Storage key (path)
   * @param data Binary data to upload
   * @returns Upload result with storage details
   */
  upload(key: string, data: Uint8Array): Promise<UploadResult>;

  /**
   * Download data from storage
   * @param key Storage key (path)
   * @returns Download result with data
   */
  download(key: string): Promise<DownloadResult>;

  /**
   * Delete data from storage
   * @param key Storage key (path)
   * @returns true if successful
   */
  delete(key: string): Promise<boolean>;

  /**
   * Check if a key exists
   * @param key Storage key (path)
   * @returns true if exists
   */
  exists(key: string): Promise<boolean>;

  /**
   * Generate a signed URL for direct access
   * @param key Storage key (path)
   * @param expiresIn Expiration time in seconds
   * @returns Signed URL
   */
  getSignedUrl(key: string, expiresIn: number): Promise<string>;
}
