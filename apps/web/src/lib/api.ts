/**
 * Supabase API client for CoherenceLab
 * Replaces the previous REST API client with direct Supabase queries
 */

import { supabase } from './supabase';
import type {
  Device,
  DeviceInsert,
  DeviceUpdate,
  SamplingProfile,
  SamplingProfileInsert,
  SamplingProfileUpdate,
  AnalysisJob,
  AnalysisResult,
  DeviceClientType,
  DeviceStatus,
} from './database.types';

// Error class for API errors
export class ApiError extends Error {
  constructor(public code: string, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

// Helper to generate device token
async function generateDeviceToken(): Promise<string> {
  const { data, error } = await supabase.rpc('generate_device_token');
  if (error) throw new ApiError(error.code, error.message);
  return data;
}

// Device with sampling profiles count for list view
export interface DeviceWithCount extends Device {
  sampling_profiles: { count: number }[];
}

// Device with full sampling profiles for detail view
export interface DeviceWithProfiles extends Device {
  sampling_profiles: SamplingProfile[];
}

export const api = {
  // Devices
  devices: {
    async list(): Promise<DeviceWithCount[]> {
      const { data, error } = await supabase
        .from('devices')
        .select('*, sampling_profiles(count)')
        .order('created_at', { ascending: false });

      if (error) throw new ApiError(error.code, error.message);
      return data as DeviceWithCount[];
    },

    async get(id: string): Promise<DeviceWithProfiles> {
      const { data, error } = await supabase
        .from('devices')
        .select('*, sampling_profiles(*)')
        .eq('id', id)
        .single();

      if (error) throw new ApiError(error.code, error.message);
      return data as DeviceWithProfiles;
    },

    async create(input: {
      name: string;
      description?: string;
      clientType?: DeviceClientType;
    }): Promise<Device> {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new ApiError('AUTH_ERROR', 'Not authenticated');

      // Generate device token
      const deviceToken = await generateDeviceToken();

      const insertData: DeviceInsert = {
        user_id: user.id,
        name: input.name,
        description: input.description ?? null,
        client_type: input.clientType ?? 'unknown',
        device_token: deviceToken,
      };

      const { data, error } = await supabase
        .from('devices')
        .insert(insertData)
        .select()
        .single();

      if (error) throw new ApiError(error.code, error.message);
      return data;
    },

    async update(id: string, input: {
      name?: string;
      description?: string;
      status?: DeviceStatus;
    }): Promise<Device> {
      const updateData: DeviceUpdate = {};
      if (input.name !== undefined) updateData.name = input.name;
      if (input.description !== undefined) updateData.description = input.description;
      if (input.status !== undefined) updateData.status = input.status;

      const { data, error } = await supabase
        .from('devices')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw new ApiError(error.code, error.message);
      return data;
    },

    async delete(id: string): Promise<void> {
      const { error } = await supabase
        .from('devices')
        .delete()
        .eq('id', id);

      if (error) throw new ApiError(error.code, error.message);
    },

    async regenerateToken(id: string): Promise<Device> {
      const deviceToken = await generateDeviceToken();

      const { data, error } = await supabase
        .from('devices')
        .update({ device_token: deviceToken })
        .eq('id', id)
        .select()
        .single();

      if (error) throw new ApiError(error.code, error.message);
      return data;
    },
  },

  // Sampling Profiles
  profiles: {
    async list(deviceId: string): Promise<SamplingProfile[]> {
      const { data, error } = await supabase
        .from('sampling_profiles')
        .select('*')
        .eq('device_id', deviceId)
        .order('created_at', { ascending: false });

      if (error) throw new ApiError(error.code, error.message);
      return data;
    },

    async get(id: string): Promise<SamplingProfile> {
      const { data, error } = await supabase
        .from('sampling_profiles')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw new ApiError(error.code, error.message);
      return data;
    },

    async create(deviceId: string, input: {
      label: string;
      sampleRateHz: number;
      sampleSizeBytes: number;
      metadata?: Record<string, unknown>;
      isActive?: boolean;
    }): Promise<SamplingProfile> {
      const insertData: SamplingProfileInsert = {
        device_id: deviceId,
        label: input.label,
        sample_rate_hz: input.sampleRateHz,
        sample_size_bytes: input.sampleSizeBytes,
        metadata: input.metadata ?? {},
        is_active: input.isActive ?? true,
      };

      const { data, error } = await supabase
        .from('sampling_profiles')
        .insert(insertData)
        .select()
        .single();

      if (error) throw new ApiError(error.code, error.message);
      return data;
    },

    async update(id: string, input: {
      label?: string;
      sampleRateHz?: number;
      sampleSizeBytes?: number;
      metadata?: Record<string, unknown>;
      isActive?: boolean;
    }): Promise<SamplingProfile> {
      const updateData: SamplingProfileUpdate = {};
      if (input.label !== undefined) updateData.label = input.label;
      if (input.sampleRateHz !== undefined) updateData.sample_rate_hz = input.sampleRateHz;
      if (input.sampleSizeBytes !== undefined) updateData.sample_size_bytes = input.sampleSizeBytes;
      if (input.metadata !== undefined) updateData.metadata = input.metadata;
      if (input.isActive !== undefined) updateData.is_active = input.isActive;

      const { data, error } = await supabase
        .from('sampling_profiles')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw new ApiError(error.code, error.message);
      return data;
    },

    async delete(id: string): Promise<void> {
      const { error } = await supabase
        .from('sampling_profiles')
        .delete()
        .eq('id', id);

      if (error) throw new ApiError(error.code, error.message);
    },
  },

  // Analysis Jobs
  analysis: {
    async listJobs(status?: string): Promise<AnalysisJob[]> {
      let query = supabase
        .from('analysis_jobs')
        .select('*')
        .order('created_at', { ascending: false });

      if (status) {
        query = query.eq('status', status);
      }

      const { data, error } = await query;

      if (error) throw new ApiError(error.code, error.message);
      return data;
    },

    async getJob(id: string): Promise<AnalysisJob & { results: AnalysisResult[] }> {
      const { data: job, error: jobError } = await supabase
        .from('analysis_jobs')
        .select('*')
        .eq('id', id)
        .single();

      if (jobError) throw new ApiError(jobError.code, jobError.message);

      const { data: results, error: resultsError } = await supabase
        .from('analysis_results')
        .select('*')
        .eq('job_id', id);

      if (resultsError) throw new ApiError(resultsError.code, resultsError.message);

      return { ...job, results: results ?? [] };
    },

    async createJob(input: {
      deviceIds?: string[];
      timeRangeStart: string;
      timeRangeEnd: string;
      testNames: string[];
      parameters?: Record<string, unknown>;
    }): Promise<AnalysisJob> {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new ApiError('AUTH_ERROR', 'Not authenticated');

      const { data, error } = await supabase
        .from('analysis_jobs')
        .insert({
          user_id: user.id,
          device_ids: input.deviceIds ?? null,
          time_range_start: input.timeRangeStart,
          time_range_end: input.timeRangeEnd,
          test_names: input.testNames,
          parameters: input.parameters ?? {},
        })
        .select()
        .single();

      if (error) throw new ApiError(error.code, error.message);
      return data;
    },
  },

  // Entropy samples (read-only for web app)
  samples: {
    async count(deviceId: string): Promise<number> {
      const { count, error } = await supabase
        .from('entropy_samples')
        .select('*', { count: 'exact', head: true })
        .eq('device_id', deviceId);

      if (error) throw new ApiError(error.code, error.message);
      return count ?? 0;
    },

    async getRecent(deviceId: string, limit = 100): Promise<{ timestamp: string; byte_length: number }[]> {
      const { data, error } = await supabase
        .from('entropy_samples')
        .select('timestamp, byte_length')
        .eq('device_id', deviceId)
        .order('timestamp', { ascending: false })
        .limit(limit);

      if (error) throw new ApiError(error.code, error.message);
      return data;
    },
  },
};

export { ApiError as default };
