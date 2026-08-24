import { z } from 'zod';

/**
 * Zod schema for incoming telemetry messages from ESP32
 */
export const TelemetryPayloadSchema = z.object({
  deviceId: z.string().min(1, 'deviceId cannot be empty'),
  distance: z
    .number({ invalid_type_error: 'distance must be a valid number' })
    .finite('distance cannot be infinite')
    .min(0, 'distance must be non-negative')
    .refine((val) => !Number.isNaN(val), 'distance cannot be NaN'),
  waterLevel: z
    .number({ invalid_type_error: 'waterLevel must be a valid number' })
    .finite('waterLevel cannot be infinite')
    .min(0, 'waterLevel cannot be less than 0')
    .max(100, 'waterLevel cannot exceed 100')
    .refine((val) => !Number.isNaN(val), 'waterLevel cannot be NaN'),
  flowRate: z
    .number({ invalid_type_error: 'flowRate must be a valid number' })
    .finite('flowRate cannot be infinite')
    .min(0, 'flowRate must be non-negative')
    .refine((val) => !Number.isNaN(val), 'flowRate cannot be NaN'),
  temperature: z
    .number({ invalid_type_error: 'temperature must be a valid number' })
    .finite('temperature cannot be infinite')
    .min(-40, 'temperature cannot be below -40°C')
    .max(85, 'temperature cannot exceed 85°C')
    .refine((val) => !Number.isNaN(val), 'temperature cannot be NaN'),
  humidity: z
    .number({ invalid_type_error: 'humidity must be a valid number' })
    .finite('humidity cannot be infinite')
    .min(0, 'humidity cannot be below 0%')
    .max(100, 'humidity cannot exceed 100%')
    .refine((val) => !Number.isNaN(val), 'humidity cannot be NaN'),
  status: z.string().default('NORMAL'),
  timestamp: z.string().datetime().optional(),
});

export type TelemetryPayload = z.infer<typeof TelemetryPayloadSchema>;

/**
 * Zod schema for remote configuration sent to ESP32
 */
export const RemoteConfigPayloadSchema = z.object({
  lowWaterThreshold: z
    .number()
    .min(5, 'lowWaterThreshold must be at least 5%')
    .max(40, 'lowWaterThreshold cannot exceed 40%'),
  highWaterThreshold: z
    .number()
    .min(60, 'highWaterThreshold must be at least 60%')
    .max(95, 'highWaterThreshold cannot exceed 95%'),
  publishIntervalSeconds: z
    .number()
    .int('publishIntervalSeconds must be an integer')
    .min(1, 'publishIntervalSeconds must be at least 1 second')
    .max(3600, 'publishIntervalSeconds cannot exceed 3600 seconds (1 hour)'),
});

export type RemoteConfigPayload = z.infer<typeof RemoteConfigPayloadSchema>;
