import { prisma } from '../../database/prisma.js';
import { mqttService } from '../../mqtt/mqtt.service.js';
import { UpdateConfigInput } from './config.schema.js';

export class ConfigService {
  /**
   * Retrieves configuration for a specific device, creating default if not exists
   */
  public async getDeviceConfig(deviceId: string) {
    let config = await prisma.deviceConfiguration.findUnique({
      where: { deviceId },
    });

    if (!config) {
      // Ensure device exists
      const deviceExists = await prisma.device.findUnique({ where: { deviceId } });
      if (!deviceExists) {
        return null;
      }

      config = await prisma.deviceConfiguration.create({
        data: {
          deviceId,
          lowWaterThreshold: 20.0,
          highWaterThreshold: 90.0,
          publishIntervalSeconds: 10,
        },
      });
    }

    return config;
  }

  /**
   * Updates device configuration in database and publishes the update to the ESP32 via MQTT
   */
  public async updateDeviceConfig(deviceId: string, updateData: UpdateConfigInput) {
    // Ensure device exists or create basic record
    await prisma.device.upsert({
      where: { deviceId },
      update: {},
      create: {
        deviceId,
        name: `Water Tank (${deviceId})`,
        location: 'Main Site',
        status: 'OFFLINE',
      },
    });

    const updatedConfig = await prisma.deviceConfiguration.upsert({
      where: { deviceId },
      update: {
        lowWaterThreshold: updateData.lowWaterThreshold,
        highWaterThreshold: updateData.highWaterThreshold,
        publishIntervalSeconds: updateData.publishIntervalSeconds,
      },
      create: {
        deviceId,
        lowWaterThreshold: updateData.lowWaterThreshold,
        highWaterThreshold: updateData.highWaterThreshold,
        publishIntervalSeconds: updateData.publishIntervalSeconds,
      },
    });

    // Publish configuration to MQTT broker for ESP32
    await mqttService.publishConfig(deviceId, updateData);

    return updatedConfig;
  }
}

export const configService = new ConfigService();
