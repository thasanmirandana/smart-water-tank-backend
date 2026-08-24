import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { logService } from '../modules/logs/log.service.js';
import { DeviceParamsSchema } from '../modules/devices/device.schema.js';
import { LogQuerySchema } from '../modules/logs/log.schema.js';

export const logRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  // GET /api/devices/:deviceId/logs - Get paginated system execution and event logs
  fastify.get(
    '/:deviceId/logs',
    {
      schema: {
        description: 'Get system event logs for a specific device (e.g. MQTT connect/disconnect, data ingestion, alerts)',
        tags: ['Logs'],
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
            limit: { type: 'integer', default: 50, maximum: 500 },
            offset: { type: 'integer', default: 0 },
            level: { type: 'string', enum: ['INFO', 'WARN', 'ERROR', 'DEBUG'] },
            eventType: { type: 'string' },
          },
        },
      },
    },
    async (request, reply) => {
      const params = DeviceParamsSchema.parse(request.params);
      const query = LogQuerySchema.parse(request.query);

      const logs = await logService.getDeviceLogs(params.deviceId, query);
      return reply.send(logs);
    }
  );
};
