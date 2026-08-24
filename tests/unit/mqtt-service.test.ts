import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../src/database/prisma.js', () => ({
  prisma: {
    device: {
      upsert: vi.fn(),
    },
    deviceConfiguration: {
      create: vi.fn(),
    },
    sensorReading: {
      create: vi.fn(),
    },
    systemLog: {
      create: vi.fn(),
    },
  },
}));

vi.mock('../../src/mqtt/mqtt.client.js', () => ({
  mqttClient: {
    publish: vi.fn().mockResolvedValue(true),
  },
}));

import { prisma } from '../../src/database/prisma.js';
import { mqttService } from '../../src/mqtt/mqtt.service.js';

describe('MqttService Ingestion Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should process valid telemetry and persist to database', async () => {
    vi.mocked(prisma.device.upsert).mockResolvedValue({
      id: 'dev-1',
      deviceId: 'water-tank-001',
      configuration: {
        id: 'cfg-1',
        deviceId: 'water-tank-001',
        lowWaterThreshold: 20,
        highWaterThreshold: 90,
        publishIntervalSeconds: 10,
        updatedAt: new Date(),
      },
    } as any);

    vi.mocked(prisma.sensorReading.create).mockResolvedValue({
      id: 'reading-1',
      deviceId: 'water-tank-001',
      waterLevel: 75.0,
    } as any);

    const validPayload = JSON.stringify({
      deviceId: 'water-tank-001',
      distance: 25.0,
      waterLevel: 75.0,
      flowRate: 3.2,
      temperature: 28.5,
      humidity: 68.0,
      status: 'NORMAL',
    });

    await mqttService.handleIncomingMessage('water-tank/001/telemetry', Buffer.from(validPayload));

    expect(prisma.device.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { deviceId: 'water-tank-001' },
      })
    );
    expect(prisma.sensorReading.create).toHaveBeenCalled();
  });

  it('should reject malformed non-JSON payload and record system log', async () => {
    const malformedBuffer = Buffer.from('NOT_JSON_DATA');

    await mqttService.handleIncomingMessage('water-tank/001/telemetry', malformedBuffer);

    expect(prisma.sensorReading.create).not.toHaveBeenCalled();
    expect(prisma.systemLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: 'SENSOR_DATA_REJECTED',
        }),
      })
    );
  });

  it('should reject invalid payload values (e.g. NaN or negative flowRate) and record system log', async () => {
    const invalidPayload = JSON.stringify({
      deviceId: 'water-tank-001',
      distance: 25.0,
      waterLevel: -10, // Invalid: < 0
      flowRate: -5, // Invalid: < 0
      temperature: 28.5,
      humidity: 68.0,
    });

    await mqttService.handleIncomingMessage('water-tank/001/telemetry', Buffer.from(invalidPayload));

    expect(prisma.sensorReading.create).not.toHaveBeenCalled();
    expect(prisma.systemLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: 'SENSOR_DATA_REJECTED',
        }),
      })
    );
  });
});
