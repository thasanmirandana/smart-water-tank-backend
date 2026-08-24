import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { FastifyInstance } from 'fastify';

// Mock Prisma and database helpers
vi.mock('../../src/database/prisma.js', () => ({
  prisma: {
    device: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: 'dev-1',
          deviceId: 'water-tank-001',
          name: 'Main Tank',
          location: 'Rooftop',
          tankHeightCm: 100,
          minDistanceCm: 5,
          maxDistanceCm: 100,
          status: 'ONLINE',
          lastSeenAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
          configuration: {
            lowWaterThreshold: 20,
            highWaterThreshold: 90,
            publishIntervalSeconds: 10,
            updatedAt: new Date(),
          },
          readings: [
            {
              id: 'read-1',
              waterLevel: 75.5,
              distance: 24.5,
              flowRate: 2.1,
              temperature: 28.0,
              humidity: 65.0,
              status: 'NORMAL',
              timestamp: new Date(),
            },
          ],
        },
      ]),
      findUnique: vi.fn().mockImplementation(({ where }) => {
        if (where.deviceId === 'water-tank-001') {
          return Promise.resolve({
            id: 'dev-1',
            deviceId: 'water-tank-001',
            name: 'Main Tank',
            location: 'Rooftop',
            tankHeightCm: 100,
            minDistanceCm: 5,
            maxDistanceCm: 100,
            status: 'ONLINE',
            lastSeenAt: new Date(),
            createdAt: new Date(),
            updatedAt: new Date(),
            configuration: {
              lowWaterThreshold: 20,
              highWaterThreshold: 90,
              publishIntervalSeconds: 10,
              updatedAt: new Date(),
            },
            readings: [
              {
                id: 'read-1',
                waterLevel: 75.5,
                distance: 24.5,
                flowRate: 2.1,
                temperature: 28.0,
                humidity: 65.0,
                status: 'NORMAL',
                timestamp: new Date(),
              },
            ],
          });
        }
        return Promise.resolve(null);
      }),
      upsert: vi.fn().mockResolvedValue({ id: 'dev-1', deviceId: 'water-tank-001' }),
    },
    sensorReading: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue({
        id: 'read-1',
        deviceId: 'water-tank-001',
        waterLevel: 75.5,
        distance: 24.5,
        flowRate: 2.1,
        temperature: 28.0,
        humidity: 65.0,
        status: 'NORMAL',
        timestamp: new Date(),
      }),
      count: vi.fn().mockResolvedValue(1),
    },
    deviceConfiguration: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'cfg-1',
        deviceId: 'water-tank-001',
        lowWaterThreshold: 20,
        highWaterThreshold: 90,
        publishIntervalSeconds: 10,
        updatedAt: new Date(),
      }),
      upsert: vi.fn().mockResolvedValue({
        id: 'cfg-1',
        deviceId: 'water-tank-001',
        lowWaterThreshold: 15,
        highWaterThreshold: 85,
        publishIntervalSeconds: 20,
        updatedAt: new Date(),
      }),
    },
    systemLog: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn().mockResolvedValue({ id: 'log-1' }),
    },
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  },
  isDatabaseConnected: vi.fn().mockResolvedValue(true),
}));

// Mock MQTT Client
vi.mock('../../src/mqtt/mqtt.client.js', () => ({
  mqttClient: {
    getStatus: vi.fn().mockReturnValue({ isConnected: true }),
    publish: vi.fn().mockResolvedValue(true),
    initialize: vi.fn(),
    disconnect: vi.fn().mockResolvedValue(undefined),
  },
}));

import { buildApp } from '../../src/app.js';

describe('Fastify REST API Integration Tests', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health should return system status JSON', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.status).toBe('ok');
    expect(body.database).toBe('connected');
    expect(body.mqtt).toBe('connected');
    expect(body).toHaveProperty('timestamp');
  });

  it('GET /docs should serve Swagger UI documentation or redirect to UI', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/docs/static/index.html',
    });

    expect([200, 302]).toContain(response.statusCode);
  });

  it('GET /api/devices should return 200 and an array of devices', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/devices',
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBe(1);
    expect(body[0].deviceId).toBe('water-tank-001');
    expect(body[0].status).toBe('ONLINE');
  });

  it('GET /api/devices/water-tank-001 should return device details', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/devices/water-tank-001',
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.deviceId).toBe('water-tank-001');
    expect(body.latestReading).toBeDefined();
    expect(body.configuration).toBeDefined();
  });

  it('GET /api/devices/non-existent-device should return 404 Not Found', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/devices/non-existent-device-12345',
    });

    expect(response.statusCode).toBe(404);
    const body = JSON.parse(response.body);
    expect(body.statusCode).toBe(404);
    expect(body.error).toBe('Not Found');
  });

  it('GET /random-unknown-endpoint should return 404', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/random-unknown-endpoint',
    });

    expect(response.statusCode).toBe(404);
    const body = JSON.parse(response.body);
    expect(body.statusCode).toBe(404);
  });

  it('PUT /api/devices/water-tank-001/config with valid data should update config and return 200', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: '/api/devices/water-tank-001/config',
      payload: {
        lowWaterThreshold: 15,
        highWaterThreshold: 85,
        publishIntervalSeconds: 20,
      },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.success).toBe(true);
    expect(body.configuration.lowWaterThreshold).toBe(15);
  });

  it('PUT /api/devices/water-tank-001/config with invalid values should return 400 validation error', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: '/api/devices/water-tank-001/config',
      payload: {
        lowWaterThreshold: -5, // invalid: < 5
        highWaterThreshold: 150, // invalid: > 95
        publishIntervalSeconds: 0, // invalid: < 1
      },
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.statusCode).toBe(400);
    expect(body.error).toBe('Bad Request');
  });
});
