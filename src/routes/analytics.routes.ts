import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { analyticsService } from '../modules/analytics/analytics.service.js';
import { logService } from '../modules/logs/log.service.js';
import { DeviceParamsSchema } from '../modules/devices/device.schema.js';

export const analyticsRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  // GET /api/devices/:deviceId/analytics - Get advanced analytics, trends, time estimates & behavioral patterns
  fastify.get(
    '/:deviceId/analytics',
    {
      schema: {
        description: 'Get transparent server-side analytics, fill/empty estimates via linear regression, anomalies, and behavioral consumption patterns',
        tags: ['Analytics'],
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
      const report = await analyticsService.getDeviceAnalytics(params.deviceId);

      if (!report) {
        return reply.status(404).send({
          statusCode: 404,
          error: 'Not Found',
          message: `Device '${params.deviceId}' not found.`,
        });
      }

      return reply.send(report);
    }
  );

  // GET /api/devices/:deviceId/alerts - Get recent alerts and abnormal events
  fastify.get(
    '/:deviceId/alerts',
    {
      schema: {
        description: 'Get recent abnormal events, threshold breaches, and warning logs for a device',
        tags: ['Alerts'],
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
      const alerts = await logService.getDeviceAlerts(params.deviceId);
      return reply.send(alerts);
    }
  );
};
