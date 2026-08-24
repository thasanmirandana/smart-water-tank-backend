import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { deviceService } from '../modules/devices/device.service.js';
import { DeviceParamsSchema } from '../modules/devices/device.schema.js';

export const deviceRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  // GET /api/devices - List all registered devices
  fastify.get(
    '/',
    {
      schema: {
        description: 'Get all registered water tank devices with real-time status and latest reading',
        tags: ['Devices'],
        response: {
          200: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                deviceId: { type: 'string' },
                name: { type: 'string' },
                location: { type: 'string' },
                tankHeightCm: { type: 'number' },
                minDistanceCm: { type: 'number' },
                maxDistanceCm: { type: 'number' },
                status: { type: 'string', enum: ['ONLINE', 'WARNING', 'OFFLINE'] },
                lastSeenAt: { type: ['string', 'null'] },
                createdAt: { type: 'string' },
                updatedAt: { type: 'string' },
                latestReading: {
                  type: ['object', 'null'],
                  properties: {
                    id: { type: 'string' },
                    waterLevel: { type: 'number' },
                    distance: { type: 'number' },
                    flowRate: { type: 'number' },
                    temperature: { type: 'number' },
                    humidity: { type: 'number' },
                    status: { type: 'string' },
                    timestamp: { type: 'string' },
                  },
                },
                configuration: {
                  type: ['object', 'null'],
                  properties: {
                    lowWaterThreshold: { type: 'number' },
                    highWaterThreshold: { type: 'number' },
                    publishIntervalSeconds: { type: 'number' },
                    updatedAt: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const devices = await deviceService.getAllDevices();
      return reply.send(devices);
    }
  );

  // GET /api/devices/:deviceId - Get specific device details
  fastify.get(
    '/:deviceId',
    {
      schema: {
        description: 'Get a specific water tank device details, status, latest reading, and configuration',
        tags: ['Devices'],
        params: {
          type: 'object',
          required: ['deviceId'],
          properties: {
            deviceId: { type: 'string' },
          },
        },
      },
    },
    async (request, reply) => {
      const params = DeviceParamsSchema.parse(request.params);
      const device = await deviceService.getDeviceById(params.deviceId);

      if (!device) {
        return reply.status(404).send({
          statusCode: 404,
          error: 'Not Found',
          message: `Device '${params.deviceId}' was not found.`,
        });
      }

      return reply.send(device);
    }
  );
};
