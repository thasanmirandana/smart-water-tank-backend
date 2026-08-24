import { z } from 'zod';

export const UpdateConfigSchema = z.object({
  lowWaterThreshold: z
    .number({ invalid_type_error: 'lowWaterThreshold must be a number' })
    .min(5, 'lowWaterThreshold must be at least 5%')
    .max(40, 'lowWaterThreshold cannot exceed 40%'),
  highWaterThreshold: z
    .number({ invalid_type_error: 'highWaterThreshold must be a number' })
    .min(60, 'highWaterThreshold must be at least 60%')
    .max(95, 'highWaterThreshold cannot exceed 95%'),
  publishIntervalSeconds: z
    .number({ invalid_type_error: 'publishIntervalSeconds must be a number' })
    .int('publishIntervalSeconds must be an integer')
    .min(1, 'publishIntervalSeconds must be at least 1 second')
    .max(3600, 'publishIntervalSeconds cannot exceed 3600 seconds'),
});

export type UpdateConfigInput = z.infer<typeof UpdateConfigSchema>;
