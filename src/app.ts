import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { logger } from './utils/logger.js';
import { errorHandler } from './middleware/error-handler.js';
import { env } from './config/env.js';

// Route imports
import { healthRoutes } from './routes/health.routes.js';
import { deviceRoutes } from './routes/device.routes.js';
import { readingRoutes } from './routes/reading.routes.js';
import { analyticsRoutes } from './routes/analytics.routes.js';
import { configurationRoutes } from './routes/configuration.routes.js';
import { logRoutes } from './routes/log.routes.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: false, // Using our own centralized Pino logger
    trustProxy: true,
  });

  // Global Error Handler
  app.setErrorHandler(errorHandler);

  // Security Headers (Helmet)
  await app.register(helmet, {
    contentSecurityPolicy: process.env.NODE_ENV === 'production',
  });

  // CORS Configuration
  await app.register(cors, {
    origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(','),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  // Rate Limiting
  await app.register(rateLimit, {
    max: 200, // 200 requests
    timeWindow: '1 minute',
  });

  // OpenAPI / Swagger Documentation
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Smart Water Tank Monitoring IoT Backend API',
        description: 'Production-ready REST API and MQTT ingestion service for ESP32 Smart Water Tank Monitoring System.',
        version: '1.0.0',
      },
      servers: [
        {
          url: '/',
          description: 'Current Environment',
        },
      ],
      tags: [
        { name: 'Health', description: 'System health & uptime diagnostics' },
        { name: 'Devices', description: 'IoT Device registry and status' },
        { name: 'Readings', description: 'Telemetry readings and historical statistics' },
        { name: 'Analytics', description: 'Predictive empty/full time, behavioral patterns and anomalies' },
        { name: 'Alerts', description: 'Abnormal events and threshold alerts' },
        { name: 'Configuration', description: 'Remote device thresholds and publish interval management' },
        { name: 'Logs', description: 'System and MQTT execution logs' },
      ],
    },
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: true,
    },
    staticCSP: false,
  });

  // Root & Health routes
  await app.register(healthRoutes);

  // API Routes
  await app.register(
    async (api) => {
      await api.register(deviceRoutes, { prefix: '/devices' });
      await api.register(readingRoutes, { prefix: '/devices' });
      await api.register(analyticsRoutes, { prefix: '/devices' });
      await api.register(configurationRoutes, { prefix: '/devices' });
      await api.register(logRoutes, { prefix: '/devices' });
    },
    { prefix: '/api' }
  );

  // 404 Handler
  app.setNotFoundHandler((request, reply) => {
    logger.warn({ url: request.url, method: request.method }, 'Route not found');
    reply.status(404).send({
      statusCode: 404,
      error: 'Not Found',
      message: `Cannot ${request.method} ${request.url}`,
    });
  });

  return app;
}
