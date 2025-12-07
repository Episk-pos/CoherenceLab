/**
 * Database types for Supabase
 * Generated from schema - update when schema changes
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = 'user' | 'admin';
export type DeviceClientType = 'raspi' | 'android' | 'ios' | 'linux' | 'unknown';
export type DeviceStatus = 'active' | 'inactive' | 'error';
export type AnalysisJobStatus = 'queued' | 'running' | 'completed' | 'failed';
export type StorageChunkStatus = 'pending' | 'uploading' | 'uploaded' | 'failed';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          role: UserRole;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          role?: UserRole;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          role?: UserRole;
          created_at?: string;
          updated_at?: string;
        };
      };
      devices: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          description: string | null;
          client_type: DeviceClientType;
          device_token: string;
          status: DeviceStatus;
          created_at: string;
          last_seen_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          description?: string | null;
          client_type?: DeviceClientType;
          device_token: string;
          status?: DeviceStatus;
          created_at?: string;
          last_seen_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          description?: string | null;
          client_type?: DeviceClientType;
          device_token?: string;
          status?: DeviceStatus;
          created_at?: string;
          last_seen_at?: string | null;
        };
      };
      sampling_profiles: {
        Row: {
          id: string;
          device_id: string;
          label: string;
          sample_rate_hz: number;
          sample_size_bytes: number;
          metadata: Json;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          device_id: string;
          label: string;
          sample_rate_hz: number;
          sample_size_bytes: number;
          metadata?: Json;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          device_id?: string;
          label?: string;
          sample_rate_hz?: number;
          sample_size_bytes?: number;
          metadata?: Json;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      entropy_samples: {
        Row: {
          id: string;
          device_id: string;
          profile_id: string;
          timestamp: string;
          sequence: number;
          byte_length: number;
          sample_data: string; // bytea as base64
          storage_chunk_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          device_id: string;
          profile_id: string;
          timestamp?: string;
          sequence: number;
          byte_length: number;
          sample_data: string;
          storage_chunk_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          device_id?: string;
          profile_id?: string;
          timestamp?: string;
          sequence?: number;
          byte_length?: number;
          sample_data?: string;
          storage_chunk_id?: string | null;
          created_at?: string;
        };
      };
      storage_chunks: {
        Row: {
          id: string;
          storage_provider: string;
          bucket: string;
          object_key: string;
          size_bytes: number;
          byte_count: number;
          sample_count: number;
          min_timestamp: string;
          max_timestamp: string;
          device_ids: string[];
          uploaded_at: string | null;
          status: StorageChunkStatus;
          created_at: string;
        };
        Insert: {
          id?: string;
          storage_provider?: string;
          bucket: string;
          object_key: string;
          size_bytes: number;
          byte_count: number;
          sample_count: number;
          min_timestamp: string;
          max_timestamp: string;
          device_ids: string[];
          uploaded_at?: string | null;
          status?: StorageChunkStatus;
          created_at?: string;
        };
        Update: {
          id?: string;
          storage_provider?: string;
          bucket?: string;
          object_key?: string;
          size_bytes?: number;
          byte_count?: number;
          sample_count?: number;
          min_timestamp?: string;
          max_timestamp?: string;
          device_ids?: string[];
          uploaded_at?: string | null;
          status?: StorageChunkStatus;
          created_at?: string;
        };
      };
      analysis_jobs: {
        Row: {
          id: string;
          user_id: string;
          device_ids: string[] | null;
          time_range_start: string;
          time_range_end: string;
          test_names: string[];
          parameters: Json;
          status: AnalysisJobStatus;
          error_message: string | null;
          created_at: string;
          started_at: string | null;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          device_ids?: string[] | null;
          time_range_start: string;
          time_range_end: string;
          test_names: string[];
          parameters?: Json;
          status?: AnalysisJobStatus;
          error_message?: string | null;
          created_at?: string;
          started_at?: string | null;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          device_ids?: string[] | null;
          time_range_start?: string;
          time_range_end?: string;
          test_names?: string[];
          parameters?: Json;
          status?: AnalysisJobStatus;
          error_message?: string | null;
          created_at?: string;
          started_at?: string | null;
          completed_at?: string | null;
        };
      };
      analysis_results: {
        Row: {
          id: string;
          job_id: string;
          test_name: string;
          device_id: string | null;
          summary: Json;
          metrics: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          job_id: string;
          test_name: string;
          device_id?: string | null;
          summary: Json;
          metrics: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          job_id?: string;
          test_name?: string;
          device_id?: string | null;
          summary?: Json;
          metrics?: Json;
          created_at?: string;
        };
      };
      chunk_analysis: {
        Row: {
          id: string;
          chunk_id: string;
          tests: Json;
          metrics: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          chunk_id: string;
          tests: Json;
          metrics: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          chunk_id?: string;
          tests?: Json;
          metrics?: Json;
          created_at?: string;
        };
      };
      device_timeslice_stats: {
        Row: {
          id: string;
          device_id: string;
          bucket_start: string;
          bucket_end: string;
          sample_count: number;
          byte_count: number;
          entropy_estimate: number | null;
          uniformity_chi_square: Json | null;
          runs_test: Json | null;
          autocorrelation: Json | null;
          extra: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          device_id: string;
          bucket_start: string;
          bucket_end: string;
          sample_count: number;
          byte_count: number;
          entropy_estimate?: number | null;
          uniformity_chi_square?: Json | null;
          runs_test?: Json | null;
          autocorrelation?: Json | null;
          extra?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          device_id?: string;
          bucket_start?: string;
          bucket_end?: string;
          sample_count?: number;
          byte_count?: number;
          entropy_estimate?: number | null;
          uniformity_chi_square?: Json | null;
          runs_test?: Json | null;
          autocorrelation?: Json | null;
          extra?: Json;
          created_at?: string;
        };
      };
      coherence_stats: {
        Row: {
          id: string;
          bucket_start: string;
          bucket_end: string;
          device_a_id: string;
          device_b_id: string;
          correlation_metrics: Json;
          tests: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          bucket_start: string;
          bucket_end: string;
          device_a_id: string;
          device_b_id: string;
          correlation_metrics: Json;
          tests?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          bucket_start?: string;
          bucket_end?: string;
          device_a_id?: string;
          device_b_id?: string;
          correlation_metrics?: Json;
          tests?: Json;
          created_at?: string;
        };
      };
      maintenance_log: {
        Row: {
          id: string;
          operation_type: string;
          target_table: string;
          details: Json;
          rows_affected: number | null;
          bytes_freed: number | null;
          executed_at: string;
          duration_ms: number | null;
        };
        Insert: {
          id?: string;
          operation_type: string;
          target_table: string;
          details?: Json;
          rows_affected?: number | null;
          bytes_freed?: number | null;
          executed_at?: string;
          duration_ms?: number | null;
        };
        Update: {
          id?: string;
          operation_type?: string;
          target_table?: string;
          details?: Json;
          rows_affected?: number | null;
          bytes_freed?: number | null;
          executed_at?: string;
          duration_ms?: number | null;
        };
      };
    };
    Functions: {
      generate_device_token: {
        Args: Record<string, never>;
        Returns: string;
      };
      get_user_device_count: {
        Args: { user_uuid: string };
        Returns: number;
      };
    };
    Enums: {
      user_role: UserRole;
      device_client_type: DeviceClientType;
      device_status: DeviceStatus;
      analysis_job_status: AnalysisJobStatus;
      storage_chunk_status: StorageChunkStatus;
    };
  };
}

// Convenience type aliases
export type Profile = Database['public']['Tables']['profiles']['Row'];
export type Device = Database['public']['Tables']['devices']['Row'];
export type SamplingProfile = Database['public']['Tables']['sampling_profiles']['Row'];
export type EntropySample = Database['public']['Tables']['entropy_samples']['Row'];
export type StorageChunk = Database['public']['Tables']['storage_chunks']['Row'];
export type AnalysisJob = Database['public']['Tables']['analysis_jobs']['Row'];
export type AnalysisResult = Database['public']['Tables']['analysis_results']['Row'];

// Insert types
export type DeviceInsert = Database['public']['Tables']['devices']['Insert'];
export type SamplingProfileInsert = Database['public']['Tables']['sampling_profiles']['Insert'];
export type AnalysisJobInsert = Database['public']['Tables']['analysis_jobs']['Insert'];

// Update types
export type DeviceUpdate = Database['public']['Tables']['devices']['Update'];
export type SamplingProfileUpdate = Database['public']['Tables']['sampling_profiles']['Update'];
