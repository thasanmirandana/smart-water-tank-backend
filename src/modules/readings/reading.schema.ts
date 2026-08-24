import { z } from 'zod';

export const ReadingQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type ReadingQuery = z.infer<typeof ReadingQuerySchema>;

export const StatisticsQuerySchema = z.object({
  range: z.enum(['1h', '6h', '24h', '7d', '30d']).default('24h'),
});

export type StatisticsQuery = z.infer<typeof StatisticsQuerySchema>;

export interface ReadingStatistics {
  range: string;
  from: Date;
  to: Date;
  totalReadings: number;
  waterLevel: {
    min: number;
    max: number;
    avg: number;
  };
  flowRate: {
    min: number;
    max: number;
    avg: number;
  };
  temperature: {
    min: number;
    max: number;
    avg: number;
  };
  humidity: {
    min: number;
    max: number;
    avg: number;
  };
}
