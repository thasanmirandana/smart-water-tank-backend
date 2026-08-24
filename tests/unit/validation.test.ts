import { describe, it, expect } from 'vitest';
import { TelemetryPayloadSchema, RemoteConfigPayloadSchema } from '../../src/mqtt/mqtt.types.js';

describe('TelemetryPayloadSchema Validation', () => {
  it('should validate a correct ESP32 telemetry payload', () => {
    const payload = {
      deviceId: 'water-tank-001',
      distance: 8.2,
      waterLevel: 73.4,
      flowRate: 2.13,
      temperature: 29.4,
      humidity: 71.2,
      status: 'NORMAL',
    };

    const result = TelemetryPayloadSchema.safeParse(payload);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.deviceId).toBe('water-tank-001');
      expect(result.data.waterLevel).toBe(73.4);
    }
  });

  it('should reject NaN values in telemetry fields', () => {
    const invalidPayload = {
      deviceId: 'water-tank-001',
      distance: NaN,
      waterLevel: 73.4,
      flowRate: 2.13,
      temperature: 29.4,
      humidity: 71.2,
      status: 'NORMAL',
    };

    const result = TelemetryPayloadSchema.safeParse(invalidPayload);
    expect(result.success).toBe(false);
  });

  it('should reject waterLevel exceeding 100%', () => {
    const invalidPayload = {
      deviceId: 'water-tank-001',
      distance: 8.2,
      waterLevel: 105.0,
      flowRate: 2.13,
      temperature: 29.4,
      humidity: 71.2,
    };

    const result = TelemetryPayloadSchema.safeParse(invalidPayload);
    expect(result.success).toBe(false);
  });

  it('should reject negative flow rates', () => {
    const invalidPayload = {
      deviceId: 'water-tank-001',
      distance: 8.2,
      waterLevel: 50.0,
      flowRate: -1.5,
      temperature: 25.0,
      humidity: 60.0,
    };

    const result = TelemetryPayloadSchema.safeParse(invalidPayload);
    expect(result.success).toBe(false);
  });

  it('should reject empty deviceId', () => {
    const invalidPayload = {
      deviceId: '',
      distance: 8.2,
      waterLevel: 50.0,
      flowRate: 1.5,
      temperature: 25.0,
      humidity: 60.0,
    };

    const result = TelemetryPayloadSchema.safeParse(invalidPayload);
    expect(result.success).toBe(false);
  });
});

describe('RemoteConfigPayloadSchema Validation', () => {
  it('should accept valid configuration values', () => {
    const validConfig = {
      lowWaterThreshold: 20,
      highWaterThreshold: 90,
      publishIntervalSeconds: 10,
    };

    const result = RemoteConfigPayloadSchema.safeParse(validConfig);
    expect(result.success).toBe(true);
  });

  it('should reject dangerous or out-of-range lowWaterThreshold', () => {
    const invalidConfig = {
      lowWaterThreshold: 2, // below minimum 5%
      highWaterThreshold: 90,
      publishIntervalSeconds: 10,
    };

    const result = RemoteConfigPayloadSchema.safeParse(invalidConfig);
    expect(result.success).toBe(false);
  });

  it('should reject out-of-range publishIntervalSeconds', () => {
    const invalidConfig = {
      lowWaterThreshold: 20,
      highWaterThreshold: 90,
      publishIntervalSeconds: 0, // must be >= 1s
    };

    const result = RemoteConfigPayloadSchema.safeParse(invalidConfig);
    expect(result.success).toBe(false);
  });
});
