import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { isDatabaseConnected } from '../database/prisma.js';
import { mqttClient } from '../mqtt/mqtt.client.js';

export const healthRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  fastify.get(
    '/health',
    {
      schema: {
        description: 'System health check for Render and external monitoring',
        tags: ['Health'],
        response: {
          200: {
            type: 'object',
            properties: {
              status: { type: 'string' },
              database: { type: 'string' },
              mqtt: { type: 'string' },
              timestamp: { type: 'string' },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const dbConnected = await isDatabaseConnected();
      const mqttConnected = mqttClient.getStatus().isConnected;

      const isHealthy = dbConnected;

      return reply.status(isHealthy ? 200 : 503).send({
        status: isHealthy ? 'ok' : 'degraded',
        database: dbConnected ? 'connected' : 'disconnected',
        mqtt: mqttConnected ? 'connected' : 'disconnected',
        timestamp: new Date().toISOString(),
      });
    }
  );
};
