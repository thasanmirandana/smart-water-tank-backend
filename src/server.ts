import { buildApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { prisma, isDatabaseConnected } from './database/prisma.js';
import { mqttClient } from './mqtt/mqtt.client.js';
import { mqttService } from './mqtt/mqtt.service.js';

async function startServer() {
  try {
    // 1. Check PostgreSQL Database Connection
    logger.info('Connecting to PostgreSQL database...');
    const dbOk = await isDatabaseConnected();
    if (dbOk) {
      logger.info('✅ PostgreSQL connected successfully');
    } else {
      logger.warn('⚠️ Warning: Database connection failed. Will continue and retry on subsequent queries.');
    }

    // 2. Initialize and Start MQTT Client
    mqttClient.initialize(async (topic, message) => {
      await mqttService.handleIncomingMessage(topic, message);
    });

    // 3. Build and Start Fastify Server
    const app = await buildApp();
    const port = env.PORT;
    const host = '0.0.0.0'; // Essential for Render and cloud hosting

    await app.listen({ port, host });
    logger.info(`🚀 Smart Water Tank Backend running on http://${host}:${port}`);
    logger.info(`📚 Swagger OpenAPI Documentation available at http://${host}:${port}/docs`);
    logger.info(`🩺 Health Check endpoint available at http://${host}:${port}/health`);

    // Graceful Shutdown Handler
    const shutdown = async (signal: string) => {
      logger.info(`🛑 Received ${signal}. Starting graceful shutdown...`);
      try {
        await app.close();
        logger.info('Fastify HTTP server closed.');

        await mqttClient.disconnect();
        logger.info('MQTT client disconnected.');

        await prisma.$disconnect();
        logger.info('Prisma disconnected.');

        process.exit(0);
      } catch (err) {
        logger.error({ err }, 'Error during graceful shutdown');
        process.exit(1);
      }
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    logger.fatal({ err: error }, 'Fatal error during server startup');
    process.exit(1);
  }
}

startServer();
