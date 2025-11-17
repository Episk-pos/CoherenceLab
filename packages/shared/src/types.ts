/**
 * Shared types across CoherenceLab services
 */

export type UserRole = 'user' | 'admin';

export type DeviceClientType = 'raspi' | 'android' | 'ios' | 'linux' | 'unknown';

export type DeviceStatus = 'active' | 'inactive' | 'error';

export type AnalysisJobStatus = 'queued' | 'running' | 'completed' | 'failed';

export type StorjChunkStatus = 'pending' | 'uploading' | 'uploaded' | 'failed';

export interface User {
  id: string;
  email: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

export interface Device {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  clientType: DeviceClientType;
  status: DeviceStatus;
  createdAt: Date;
  lastSeenAt: Date | null;
}

export interface SamplingProfile {
  id: string;
  deviceId: string;
  label: string;
  sampleRateHz: number;
  sampleSizeBytes: number;
  metadata: Record<string, any>;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface EntropySample {
  id: string;
  deviceId: string;
  profileId: string;
  timestamp: Date;
  sequence: number;
  byteLength: number;
  storjChunkId: string | null;
}

export interface StorjChunk {
  id: string;
  bucket: string;
  objectKey: string;
  sizeBytes: number;
  sampleCount: number;
  minTimestamp: Date;
  maxTimestamp: Date;
  deviceIds: string[];
  uploadedAt: Date | null;
  status: StorjChunkStatus;
}

export interface AnalysisJob {
  id: string;
  userId: string;
  deviceIds: string[] | null;
  timeRangeStart: Date;
  timeRangeEnd: Date;
  testNames: string[];
  parameters: Record<string, any>;
  status: AnalysisJobStatus;
  errorMessage: string | null;
  createdAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
}

export interface AnalysisResult {
  id: string;
  jobId: string;
  testName: string;
  deviceId: string | null;
  summary: Record<string, any>;
  metrics: Record<string, any>;
  createdAt: Date;
}

// WebSocket message types
export interface EntropyStreamMessage {
  timestamp: string; // ISO 8601
  sequence: number;
  profileId: string;
  bytes: string; // base64 encoded
}

export interface AuthTokenPayload {
  userId: string;
  email: string;
  role: UserRole;
}

export interface DeviceTokenPayload {
  deviceId: string;
  userId: string;
}
