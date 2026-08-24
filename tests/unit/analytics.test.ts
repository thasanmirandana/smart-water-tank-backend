import { describe, it, expect, vi } from 'vitest';

vi.mock('../../src/database/prisma.js', () => ({
  prisma: {
    device: {
      findUnique: vi.fn(),
    },
    sensorReading: {
      findMany: vi.fn(),
    },
  },
}));

import { prisma } from '../../src/database/prisma.js';
import { analyticsService } from '../../src/modules/analytics/analytics.service.js';

describe('AnalyticsService Unit Tests', () => {
  it('should return empty report with INSUFFICIENT_DATA when no readings exist', async () => {
    vi.mocked(prisma.device.findUnique).mockResolvedValue({
      id: 'dev-1',
      deviceId: 'water-tank-001',
      name: 'Test Tank',
      location: 'Site A',
      tankHeightCm: 100,
      minDistanceCm: 5,
      maxDistanceCm: 100,
      status: 'ONLINE',
      lastSeenAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      configuration: null,
    } as any);

    vi.mocked(prisma.sensorReading.findMany).mockResolvedValue([]);

    const report = await analyticsService.getDeviceAnalytics('water-tank-001');

    expect(report).not.toBeNull();
    expect(report?.dataPointsAnalyzed).toBe(0);
    expect(report?.trends.waterLevel.estimatedHoursUntilEmpty).toBe('INSUFFICIENT_DATA');
    expect(report?.trends.waterLevel.trend).toBe('STABLE');
  });

  it('should detect draining trend, calculate empty estimate, and detect rapid drop anomaly', async () => {
    const base = new Date('2026-08-24T00:00:00.000Z').getTime();

    vi.mocked(prisma.device.findUnique).mockResolvedValue({
      id: 'dev-1',
      deviceId: 'water-tank-001',
      name: 'Test Tank',
      location: 'Site A',
      tankHeightCm: 100,
      minDistanceCm: 5,
      maxDistanceCm: 100,
      status: 'ONLINE',
      lastSeenAt: new Date(base + 3 * 3600 * 1000),
      createdAt: new Date(),
      updatedAt: new Date(),
      configuration: {
        id: 'cfg-1',
        deviceId: 'water-tank-001',
        lowWaterThreshold: 20,
        highWaterThreshold: 90,
        publishIntervalSeconds: 10,
        updatedAt: new Date(),
      },
    } as any);

    // Draining simulation with a sudden rapid drop anomaly
    const mockReadings = [
      { id: '1', deviceId: 'water-tank-001', waterLevel: 80, distance: 20, flowRate: 2.0, temperature: 28, humidity: 65, status: 'NORMAL', timestamp: new Date(base), createdAt: new Date() },
      { id: '2', deviceId: 'water-tank-001', waterLevel: 75, distance: 25, flowRate: 2.0, temperature: 28, humidity: 65, status: 'NORMAL', timestamp: new Date(base + 1 * 3600 * 1000), createdAt: new Date() },
      { id: '3', deviceId: 'water-tank-001', waterLevel: 70, distance: 30, flowRate: 2.0, temperature: 28, humidity: 65, status: 'NORMAL', timestamp: new Date(base + 2 * 3600 * 1000), createdAt: new Date() },
      // Sudden drop: 70 -> 50 in 5 minutes
      { id: '4', deviceId: 'water-tank-001', waterLevel: 50, distance: 50, flowRate: 2.0, temperature: 28, humidity: 65, status: 'NORMAL', timestamp: new Date(base + 2 * 3600 * 1000 + 5 * 60 * 1000), createdAt: new Date() },
    ];

    vi.mocked(prisma.sensorReading.findMany).mockResolvedValue(mockReadings as any);

    const report = await analyticsService.getDeviceAnalytics('water-tank-001');

    expect(report).not.toBeNull();
    expect(report?.trends.waterLevel.trend).toBe('DRAINING');
    expect(typeof report?.trends.waterLevel.estimatedHoursUntilEmpty).toBe('number');
    expect(report?.anomalies.hasAnomaly).toBe(true);
    expect(report?.anomalies.anomalies.some((a) => a.type === 'RAPID_DRAIN')).toBe(true);
  });
});
