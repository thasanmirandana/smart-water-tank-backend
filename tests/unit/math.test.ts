import { describe, it, expect } from 'vitest';
import { calculateWaterLevelPrediction, calculateStatistics } from '../../src/utils/math.js';

describe('Linear Regression & Water Level Predictions', () => {
  it('should accurately calculate draining rate and estimated time until empty', () => {
    const baseTime = new Date('2026-08-24T10:00:00.000Z').getTime();

    // Draining at 4% per hour
    const points = [
      { timestamp: new Date(baseTime), value: 35.0 },
      { timestamp: new Date(baseTime + 1 * 3600 * 1000), value: 31.0 },
      { timestamp: new Date(baseTime + 2 * 3600 * 1000), value: 27.0 },
      { timestamp: new Date(baseTime + 3 * 3600 * 1000), value: 23.0 },
    ];

    const currentLevel = 35.0;
    const result = calculateWaterLevelPrediction(points, currentLevel);

    expect(result.trend).toBe('DRAINING');
    expect(result.slopePerHour).toBe(-4.0);
    // 35% / 4% per hour = 8.75 hours
    expect(result.estimatedHoursUntilEmpty).toBe(8.75);
    expect(result.estimatedHoursUntilFull).toBeNull();
  });

  it('should accurately calculate filling rate and estimated time until full', () => {
    const baseTime = new Date('2026-08-24T10:00:00.000Z').getTime();

    // Filling at 10% per hour
    const points = [
      { timestamp: new Date(baseTime), value: 40.0 },
      { timestamp: new Date(baseTime + 1 * 3600 * 1000), value: 50.0 },
      { timestamp: new Date(baseTime + 2 * 3600 * 1000), value: 60.0 },
    ];

    const currentLevel = 60.0;
    const result = calculateWaterLevelPrediction(points, currentLevel);

    expect(result.trend).toBe('FILLING');
    expect(result.slopePerHour).toBe(10.0);
    // (100 - 60) / 10 = 4.0 hours
    expect(result.estimatedHoursUntilFull).toBe(4.0);
    expect(result.estimatedHoursUntilEmpty).toBeNull();
  });

  it('should return INSUFFICIENT_DATA when there are fewer than 3 points', () => {
    const points = [
      { timestamp: new Date(), value: 50.0 },
      { timestamp: new Date(Date.now() + 10000), value: 49.8 },
    ];

    const result = calculateWaterLevelPrediction(points, 49.8);
    expect(result.estimatedHoursUntilEmpty).toBe('INSUFFICIENT_DATA');
    expect(result.estimatedHoursUntilFull).toBe('INSUFFICIENT_DATA');
    expect(result.trend).toBe('STABLE');
  });

  it('should return INSUFFICIENT_DATA when points span less than 30 seconds', () => {
    const now = Date.now();
    const points = [
      { timestamp: new Date(now), value: 50.0 },
      { timestamp: new Date(now + 5000), value: 49.9 },
      { timestamp: new Date(now + 10000), value: 49.8 },
    ];

    const result = calculateWaterLevelPrediction(points, 49.8);
    expect(result.estimatedHoursUntilEmpty).toBe('INSUFFICIENT_DATA');
    expect(result.estimatedHoursUntilFull).toBe('INSUFFICIENT_DATA');
  });
});

describe('calculateStatistics', () => {
  it('should calculate min, max, avg, and count correctly', () => {
    const values = [10.5, 20.5, 30.5, 40.5];
    const stats = calculateStatistics(values);

    expect(stats.min).toBe(10.5);
    expect(stats.max).toBe(40.5);
    expect(stats.avg).toBe(25.5);
    expect(stats.count).toBe(4);
  });

  it('should handle empty array gracefully', () => {
    const stats = calculateStatistics([]);
    expect(stats.min).toBe(0);
    expect(stats.max).toBe(0);
    expect(stats.avg).toBe(0);
    expect(stats.count).toBe(0);
  });
});
