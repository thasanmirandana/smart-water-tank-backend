import mqtt, { MqttClient, IClientOptions } from 'mqtt';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { prisma } from '../database/prisma.js';

export class MqttClientWrapper {
  private client: MqttClient | null = null;
  private isConnected = false;

  public initialize(onMessageCallback: (topic: string, message: Buffer) => Promise<void>): MqttClient {
    const brokerUrl = `mqtts://${env.MQTT_HOST}:${env.MQTT_PORT}`;

    const options: IClientOptions = {
      username: env.MQTT_USERNAME,
      password: env.MQTT_PASSWORD,
      rejectUnauthorized: true, // Validate TLS certificates
      reconnectPeriod: 5000, // Reconnect every 5 seconds
      connectTimeout: 10000,
      clean: true,
      clientId: `smart-water-backend-${Math.random().toString(16).substring(2, 8)}`,
    };

    logger.info({ host: env.MQTT_HOST, port: env.MQTT_PORT, topic: env.MQTT_TOPIC }, 'Connecting to HiveMQ Cloud MQTT broker...');

    this.client = mqtt.connect(brokerUrl, options);

    this.client.on('connect', async () => {
      this.isConnected = true;
      logger.info('✅ MQTT connected successfully to HiveMQ Cloud');

      // Record system log
      try {
        await prisma.systemLog.create({
          data: {
            level: 'INFO',
            eventType: 'MQTT_CONNECTED',
            message: `Connected to MQTT broker at ${env.MQTT_HOST}:${env.MQTT_PORT}`,
            metadata: { host: env.MQTT_HOST, port: env.MQTT_PORT },
          },
        });
      } catch (err) {
        logger.error({ err }, 'Failed to record MQTT_CONNECTED log in database');
      }

      // Subscribe to telemetry topic
      const topic = env.MQTT_TOPIC;
      this.client?.subscribe(topic, { qos: 1 }, async (err, granted) => {
        if (err) {
          logger.error({ err, topic }, '❌ MQTT subscription failed');
        } else {
          logger.info({ topic, granted }, '📡 MQTT subscription successful');
        }
      });
    });

    this.client.on('reconnect', () => {
      logger.warn('🔄 MQTT reconnecting to HiveMQ Cloud...');
    });

    this.client.on('close', async () => {
      if (this.isConnected) {
        this.isConnected = false;
        logger.warn('⚠️ MQTT disconnected from HiveMQ Cloud');
        try {
          await prisma.systemLog.create({
            data: {
              level: 'WARN',
              eventType: 'MQTT_DISCONNECTED',
              message: 'MQTT connection closed',
            },
          });
        } catch (err) {
          logger.error({ err }, 'Failed to record MQTT_DISCONNECTED log in database');
        }
      }
    });

    this.client.on('offline', () => {
      this.isConnected = false;
      logger.warn('⚠️ MQTT client went offline');
    });

    this.client.on('error', (err) => {
      logger.error({ err: err.message }, '❌ MQTT client error encountered');
    });

    this.client.on('message', async (topic, message) => {
      try {
        await onMessageCallback(topic, message);
      } catch (error) {
        logger.error({ err: error, topic }, 'Error processing incoming MQTT message');
      }
    });

    return this.client;
  }

  public getStatus(): { isConnected: boolean } {
    return {
      isConnected: this.isConnected && (this.client ? this.client.connected : false),
    };
  }

  public async publish(topic: string, message: string | object): Promise<boolean> {
    if (!this.client || !this.client.connected) {
      logger.error({ topic }, 'Cannot publish MQTT message: client is not connected');
      return false;
    }

    const payload = typeof message === 'string' ? message : JSON.stringify(message);

    return new Promise((resolve) => {
      this.client?.publish(topic, payload, { qos: 1 }, (err) => {
        if (err) {
          logger.error({ err, topic }, 'Failed to publish MQTT message');
          resolve(false);
        } else {
          logger.info({ topic, payload }, '📤 Published MQTT message successfully');
          resolve(true);
        }
      });
    });
  }

  public async disconnect(): Promise<void> {
    if (this.client) {
      return new Promise((resolve) => {
        this.client?.end(false, {}, () => {
          this.isConnected = false;
          logger.info('MQTT client disconnected gracefully');
          resolve();
        });
      });
    }
  }
}

export const mqttClient = new MqttClientWrapper();
