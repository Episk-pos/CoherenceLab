/**
 * Storj Storage Provider (Placeholder)
 *
 * Implementation of StorageProvider interface for Storj.
 * To be implemented when upgrading from Supabase Storage.
 *
 * Storj provides S3-compatible API, so this can use AWS SDK.
 */

import type { StorageProvider, UploadResult, DownloadResult } from './types';

export class StorjStorageProvider implements StorageProvider {
  readonly name = 'storj' as const;

  private accessKey: string;
  private secretKey: string;
  private bucket: string;
  private endpoint: string;

  constructor(config: {
    accessKey: string;
    secretKey: string;
    bucket: string;
    endpoint?: string;
  }) {
    this.accessKey = config.accessKey;
    this.secretKey = config.secretKey;
    this.bucket = config.bucket;
    this.endpoint = config.endpoint ?? 'https://gateway.storjshare.io';
  }

  async upload(key: string, data: Uint8Array): Promise<UploadResult> {
    // TODO: Implement using AWS SDK S3 client with Storj endpoint
    // Example:
    // const client = new S3Client({
    //   region: 'global',
    //   endpoint: this.endpoint,
    //   credentials: {
    //     accessKeyId: this.accessKey,
    //     secretAccessKey: this.secretKey,
    //   },
    // });
    // await client.send(new PutObjectCommand({
    //   Bucket: this.bucket,
    //   Key: key,
    //   Body: data,
    // }));

    throw new Error('Storj provider not yet implemented. Use Supabase provider for MVP.');
  }

  async download(key: string): Promise<DownloadResult> {
    // TODO: Implement using AWS SDK S3 client
    throw new Error('Storj provider not yet implemented. Use Supabase provider for MVP.');
  }

  async delete(key: string): Promise<boolean> {
    // TODO: Implement using AWS SDK S3 client
    throw new Error('Storj provider not yet implemented. Use Supabase provider for MVP.');
  }

  async exists(key: string): Promise<boolean> {
    // TODO: Implement using AWS SDK S3 client (HeadObject)
    throw new Error('Storj provider not yet implemented. Use Supabase provider for MVP.');
  }

  async getSignedUrl(key: string, expiresIn: number): Promise<string> {
    // TODO: Implement using AWS SDK S3 presigned URLs
    throw new Error('Storj provider not yet implemented. Use Supabase provider for MVP.');
  }
}
