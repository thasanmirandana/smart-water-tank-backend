import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { readingService } from '../modules/readings/reading.service.js';
import { DeviceParamsSchema } from '../modules/devices/device.schema.js';
import { ReadingQuerySchema, StatisticsQuerySchema } from '../modules/readings/reading.schema.js';

export const readingRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  // GET /api/devices/:deviceId/readings - Get paginated historical readings
  fastify.get(
    '/:deviceId/readings',
    {
      schema: {
        description: 'Get historical telemetry readings for a device with optional time filters and pagination',
        tags: ['Readings'],
        params: {
          type: 'object',
          required: ['deviceId'],
          properties: {
            deviceId: { type: 'string' },
          },
        },
        querystring: {
          type: 'object',
          properties: {
            from: { type: 'string', description: 'ISO 8601 start timestamp filter' },
            to: { type: 'string', description: 'ISO 8601 end timestamp filter' },
            limit: { type: 'integer', default: 50, maximum: 1000 },
            offset: { type: 'integer', default: 0 },
          },
        },
      },
    },
    async (request, reply) => {
      const params = DeviceParamsSchema.parse(request.params);
      const query = ReadingQuerySchema.parse(request.query);

      const result = await readingService.getHistoricalReadings(params.deviceId, query);
      return reply.send(result);
    }
  );

  // GET /api/devices/:deviceId/readings/latest - Get latest reading
  fastify.get(
    '/:deviceId/readings/latest',
    {
      schema: {
        description: 'Get the most recent sensor reading for a device',
        tags: ['Readings'],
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
      const reading = await readingService.getLatestReading(params.deviceId);

      if (!reading) {
        return reply.status(404).send({
          statusCode: 404,
          error: 'Not Found',
          message: `No readings found for device '${params.deviceId}'.`,
        });
      }

      return reply.send(reading);
    }
  );

  // GET /api/devices/:deviceId/statistics - Get reading statistics
  fastify.get(
    '/:deviceId/statistics',
    {
      schema: {
        description: 'Get statistical summary (min, max, avg) of sensor readings over a specified timeframe (1h, 6h, 24h, 7d, 30d)',
        tags: ['Readings'],
        params: {
          type: 'object',
          required: ['deviceId'],
          properties: {
            deviceId: { type: 'string' },
          },
        },
        querystring: {
          type: 'object',
          properties: {
            range: {
              type: 'string',
              enum: ['1h', '6h', '24h', '7d', '30d'],
              default: '24h',
            },
          },
        },
      },
    },
    async (request, reply) => {
      const params = DeviceParamsSchema.parse(request.params);
      const query = StatisticsQuerySchema.parse(request.query);

      const stats = await readingService.getReadingStatistics(params.deviceId, query.range);
      return reply.send(stats);
    }
  );
};
