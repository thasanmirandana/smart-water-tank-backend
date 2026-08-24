import { Prisma } from '@prisma/client';
import { prisma } from '../database/prisma.js';
import { logger } from '../utils/logger.js';
import { mqttClient } from './mqtt.client.js';
import {
  TelemetryPayloadSchema,
  TelemetryPayload,
  RemoteConfigPayload,
} from './mqtt.types.js';

export class MqttService {
  /**
   * Handles incoming MQTT telemetry messages from ESP32
   */
  public async handleIncomingMessage(topic: string, message: Buffer): Promise<void> {
    const rawString = message.toString('utf-8');
    logger.debug({ topic, payload: rawString }, '📥 Incoming MQTT message received');

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawString);
    } catch {
      logger.warn({ topic, rawString }, '❌ Malformed MQTT message: Invalid JSON');
      await this.recordRejectedLog(null, 'MALFORMED_JSON', 'Payload is not valid JSON', {
        rawString,
        topic,
      });
      return;
    }

    const validation = TelemetryPayloadSchema.safeParse(parsedJson);

    if (!validation.success) {
      const errorDetails = validation.error.format();
      logger.warn(
        { topic, errors: errorDetails, payload: parsedJson },
        '❌ Malformed MQTT message: Zod validation failed'
      );

      const deviceId =
        typeof parsedJson === 'object' && parsedJson !== null && 'deviceId' in parsedJson
          ? String((parsedJson as Record<string, unknown>).deviceId)
          : null;

      await this.recordRejectedLog(deviceId, 'VALIDATION_FAILED', 'Payload schema validation failed', {
        errors: errorDetails as unknown as Prisma.InputJsonValue,
        payload: parsedJson as unknown as Prisma.InputJsonValue,
        topic,
      });
      return;
    }

    const data: TelemetryPayload = validation.data;
    await this.processTelemetry(data);
  }

  /**
   * Processes a validated telemetry reading and persists to database
   */
  private async processTelemetry(data: TelemetryPayload): Promise<void> {
    const { deviceId, distance, waterLevel, flowRate, temperature, humidity, status } = data;
    const timestamp = data.timestamp ? new Date(data.timestamp) : new Date();

    try {
      // 1. Upsert Device and ensure Configuration exists
      const device = await prisma.device.upsert({
        where: { deviceId },
        update: {
          lastSeenAt: timestamp,
          status: 'ONLINE',
        },
        create: {
          deviceId,
          name: `Water Tank (${deviceId})`,
          location: 'Main Site',
          status: 'ONLINE',
          lastSeenAt: timestamp,
          configuration: {
            create: {
              lowWaterThreshold: 20.0,
              highWaterThreshold: 90.0,
              publishIntervalSeconds: 10,
            },
          },
        },
        include: {
          configuration: true,
        },
      });

      // If configuration didn't exist for previously created device, create it
      let config = device.configuration;
      if (!config) {
        config = await prisma.deviceConfiguration.create({
          data: {
            deviceId,
            lowWaterThreshold: 20.0,
            highWaterThreshold: 90.0,
            publishIntervalSeconds: 10,
          },
        });
      }

      // 2. Insert Sensor Reading
      const reading = await prisma.sensorReading.create({
        data: {
          deviceId,
          timestamp,
          distance,
          waterLevel,
          flowRate,
          temperature,
          humidity,
          status,
        },
      });

      logger.info(
        {
          deviceId,
          readingId: reading.id,
          waterLevel,
          flowRate,
          temperature,
          humidity,
        },
        '💧 Sensor reading saved successfully'
      );

      // 3. Evaluate Threshold Alerts
      if (waterLevel <= config.lowWaterThreshold) {
        await this.recordAlert(
          deviceId,
          'LOW_WATER_ALERT',
          `Low water level warning: Tank level is at ${waterLevel}% (Threshold: ${config.lowWaterThreshold}%)`,
          { waterLevel, threshold: config.lowWaterThreshold }
        );
      } else if (waterLevel >= config.highWaterThreshold) {
        await this.recordAlert(
          deviceId,
          'HIGH_WATER_ALERT',
          `High water level warning: Tank level is at ${waterLevel}% (Threshold: ${config.highWaterThreshold}%)`,
          { waterLevel, threshold: config.highWaterThreshold }
        );
      }

      // Alert if flow rate is abnormally high
      if (flowRate > 50.0) {
        await this.recordAlert(
          deviceId,
          'UNUSUAL_FLOW_ANOMALY',
          `Unusually high flow rate detected: ${flowRate} L/min`,
          { flowRate }
        );
      }
    } catch (error) {
      logger.error({ err: error, deviceId }, '❌ Database error saving sensor telemetry');
      try {
        await prisma.systemLog.create({
          data: {
            deviceId,
            level: 'ERROR',
            eventType: 'DATABASE_ERROR',
            message: `Failed to save sensor reading: ${error instanceof Error ? error.message : 'Unknown error'}`,
            metadata: { error: String(error), payload: data as unknown as Prisma.InputJsonValue },
          },
        });
      } catch (logErr) {
        logger.error({ err: logErr }, 'Failed to write DATABASE_ERROR to systemLog');
      }
    }
  }

  /**
   * Publishes remote configuration update to ESP32 over MQTT
   */
  public async publishConfig(deviceId: string, config: RemoteConfigPayload): Promise<boolean> {
    const rawNumber = deviceId.replace(/^water-tank-/, '');
    const topic1 = `water-tank/${rawNumber}/config`;
    const topic2 = `water-tank/${deviceId}/config`;

    logger.info({ deviceId, topic1, config }, 'Publishing remote configuration to device topic');

    const payload = JSON.stringify({
      lowWaterThreshold: config.lowWaterThreshold,
      highWaterThreshold: config.highWaterThreshold,
      publishIntervalSeconds: config.publishIntervalSeconds,
    });

    const success1 = await mqttClient.publish(topic1, payload);
    // Also publish to secondary topic if name pattern differs
    if (topic1 !== topic2) {
      await mqttClient.publish(topic2, payload);
    }

    try {
      await prisma.systemLog.create({
        data: {
          deviceId,
          level: 'INFO',
          eventType: 'CONFIG_UPDATED',
          message: `Remote configuration updated and published to ${topic1}`,
          metadata: { config: config as unknown as Prisma.InputJsonValue, topic: topic1 },
        },
      });
    } catch (err) {
      logger.error({ err }, 'Failed to record CONFIG_UPDATED log');
    }

    return success1;
  }

  private async recordRejectedLog(
    deviceId: string | null,
    reason: string,
    message: string,
    metadata: Prisma.InputJsonValue
  ): Promise<void> {
    try {
      await prisma.systemLog.create({
        data: {
          deviceId,
          level: 'WARN',
          eventType: 'SENSOR_DATA_REJECTED',
          message: `${reason}: ${message}`,
          metadata,
        },
      });
    } catch (err) {
      logger.error({ err }, 'Failed to write SENSOR_DATA_REJECTED log');
    }
  }

  private async recordAlert(
    deviceId: string,
    eventType: string,
    message: string,
    metadata: Prisma.InputJsonValue
  ): Promise<void> {
    try {
      await prisma.systemLog.create({
        data: {
          deviceId,
          level: 'WARN',
          eventType,
          message,
          metadata,
        },
      });
    } catch (err) {
      logger.error({ err }, 'Failed to record alert in SystemLog');
    }
  }
}

export const mqttService = new MqttService();
