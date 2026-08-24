import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { configService } from '../modules/configuration/config.service.js';
import { DeviceParamsSchema } from '../modules/devices/device.schema.js';
import { UpdateConfigSchema } from '../modules/configuration/config.schema.js';

export const configurationRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  // GET /api/devices/:deviceId/config - Get device configuration
  fastify.get(
    '/:deviceId/config',
    {
      schema: {
        description: 'Get remote threshold and publish configuration for a device',
        tags: ['Configuration'],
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
      const config = await configService.getDeviceConfig(params.deviceId);

      if (!config) {
        return reply.status(404).send({
          statusCode: 404,
          error: 'Not Found',
          message: `Configuration for device '${params.deviceId}' not found.`,
        });
      }

      return reply.send(config);
    }
  );

  // PUT /api/devices/:deviceId/config - Update device configuration and broadcast over MQTT
  fastify.put(
    '/:deviceId/config',
    {
      schema: {
        description: 'Update remote device configuration (thresholds and publish interval) and publish changes to ESP32 over MQTT',
        tags: ['Configuration'],
        params: {
          type: 'object',
          required: ['deviceId'],
          properties: {
            deviceId: { type: 'string' },
          },
        },
        body: {
          type: 'object',
          required: ['lowWaterThreshold', 'highWaterThreshold', 'publishIntervalSeconds'],
          properties: {
            lowWaterThreshold: { type: 'number', minimum: 5, maximum: 40, default: 20 },
            highWaterThreshold: { type: 'number', minimum: 60, maximum: 95, default: 90 },
            publishIntervalSeconds: { type: 'integer', minimum: 1, maximum: 3600, default: 10 },
          },
        },
      },
    },
    async (request, reply) => {
      const params = DeviceParamsSchema.parse(request.params);
      const body = UpdateConfigSchema.parse(request.body);

      const updated = await configService.updateDeviceConfig(params.deviceId, body);

      return reply.status(200).send({
        success: true,
        message: 'Device configuration updated and published to MQTT broker',
        configuration: updated,
      });
    }
  );
};
