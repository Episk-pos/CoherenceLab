/**
 * Validation schemas for sampling profile endpoints
 */

import { z } from 'zod';
import { LIMITS } from '@coherencelab/shared';

export const createProfileSchema = z.object({
  label: z.string().min(1, 'Label is required').max(100),
  sampleRateHz: z
    .number()
    .min(LIMITS.MIN_SAMPLE_RATE_HZ, `Sample rate must be at least ${LIMITS.MIN_SAMPLE_RATE_HZ} Hz`)
    .max(LIMITS.MAX_SAMPLE_RATE_HZ, `Sample rate must not exceed ${LIMITS.MAX_SAMPLE_RATE_HZ} Hz`),
  sampleSizeBytes: z
    .number()
    .int()
    .min(1, 'Sample size must be at least 1 byte')
    .max(LIMITS.MAX_SAMPLE_SIZE_BYTES, `Sample size must not exceed ${LIMITS.MAX_SAMPLE_SIZE_BYTES} bytes`),
  metadata: z.record(z.any()).optional().default({}),
  isActive: z.boolean().optional().default(true),
});

export const updateProfileSchema = z.object({
  label: z.string().min(1).max(100).optional(),
  sampleRateHz: z
    .number()
    .min(LIMITS.MIN_SAMPLE_RATE_HZ)
    .max(LIMITS.MAX_SAMPLE_RATE_HZ)
    .optional(),
  sampleSizeBytes: z
    .number()
    .int()
    .min(1)
    .max(LIMITS.MAX_SAMPLE_SIZE_BYTES)
    .optional(),
  metadata: z.record(z.any()).optional(),
  isActive: z.boolean().optional(),
});

export type CreateProfileInput = z.infer<typeof createProfileSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
