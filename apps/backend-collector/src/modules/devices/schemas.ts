/**
 * Validation schemas for device endpoints
 */

import { z } from 'zod';

export const createDeviceSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  description: z.string().max(500).optional(),
  clientType: z.enum(['raspi', 'android', 'ios', 'linux', 'unknown']).default('unknown'),
});

export const updateDeviceSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional().nullable(),
  status: z.enum(['active', 'inactive', 'error']).optional(),
});

export type CreateDeviceInput = z.infer<typeof createDeviceSchema>;
export type UpdateDeviceInput = z.infer<typeof updateDeviceSchema>;
