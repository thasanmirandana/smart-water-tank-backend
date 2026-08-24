import { z } from 'zod';

export const DeviceParamsSchema = z.object({
  deviceId: z.string().min(1, 'deviceId is required'),
});

export type DeviceParams = z.infer<typeof DeviceParamsSchema>;

export type DeviceHealthStatus = 'ONLINE' | 'WARNING' | 'OFFLINE';

export interface FormattedDevice {
  id: string;
  deviceId: string;
  name: string;
  location: string;
  tankHeightCm: number;
  minDistanceCm: number;
  maxDistanceCm: number;
  status: DeviceHealthStatus;
  lastSeenAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  latestReading?: {
    id: string;
    waterLevel: number;
    distance: number;
    flowRate: number;
    temperature: number;
    humidity: number;
    status: string;
    timestamp: Date;
  } | null;
  configuration?: {
    lowWaterThreshold: number;
    highWaterThreshold: number;
    publishIntervalSeconds: number;
    updatedAt: Date;
  } | null;
}
