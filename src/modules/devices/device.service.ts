import { prisma } from '../../database/prisma.js';
import { env } from '../../config/env.js';
import { FormattedDevice, DeviceHealthStatus } from './device.schema.js';

export class DeviceService {
  /**
   * Evaluates the dynamic health status of a device based on its lastSeenAt timestamp
   */
  public calculateHealth(lastSeenAt: Date | string | null | undefined): DeviceHealthStatus {
    if (!lastSeenAt) {
      return 'OFFLINE';
    }

    const lastSeenTime = new Date(lastSeenAt).getTime();
    const diffSeconds = (Date.now() - lastSeenTime) / 1000;

    if (diffSeconds <= env.ONLINE_THRESHOLD_SECONDS) {
      return 'ONLINE';
    } else if (diffSeconds <= env.WARNING_THRESHOLD_SECONDS) {
      return 'WARNING';
    } else {
      return 'OFFLINE';
    }
  }

  /**
   * Retrieves all registered water tank devices with dynamic status & latest reading
   */
  public async getAllDevices(): Promise<FormattedDevice[]> {
    const devices = await prisma.device.findMany({
      include: {
        configuration: {
          select: {
            lowWaterThreshold: true,
            highWaterThreshold: true,
            publishIntervalSeconds: true,
            updatedAt: true,
          },
        },
        readings: {
          orderBy: { timestamp: 'desc' },
          take: 1,
          select: {
            id: true,
            waterLevel: true,
            distance: true,
            flowRate: true,
            temperature: true,
            humidity: true,
            status: true,
            timestamp: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return devices.map((d) => {
      const dynamicStatus = this.calculateHealth(d.lastSeenAt);
      const latestReading = d.readings.length > 0 ? d.readings[0] : null;

      return {
        id: d.id,
        deviceId: d.deviceId,
        name: d.name,
        location: d.location,
        tankHeightCm: d.tankHeightCm,
        minDistanceCm: d.minDistanceCm,
        maxDistanceCm: d.maxDistanceCm,
        status: dynamicStatus,
        lastSeenAt: d.lastSeenAt,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
        latestReading,
        configuration: d.configuration,
      };
    });
  }

  /**
   * Retrieves a single device by its deviceId
   */
  public async getDeviceById(deviceId: string): Promise<FormattedDevice | null> {
    const device = await prisma.device.findUnique({
      where: { deviceId },
      include: {
        configuration: {
          select: {
            lowWaterThreshold: true,
            highWaterThreshold: true,
            publishIntervalSeconds: true,
            updatedAt: true,
          },
        },
        readings: {
          orderBy: { timestamp: 'desc' },
          take: 1,
          select: {
            id: true,
            waterLevel: true,
            distance: true,
            flowRate: true,
            temperature: true,
            humidity: true,
            status: true,
            timestamp: true,
          },
        },
      },
    });

    if (!device) {
      return null;
    }

    const dynamicStatus = this.calculateHealth(device.lastSeenAt);
    const latestReading = device.readings.length > 0 ? device.readings[0] : null;

    return {
      id: device.id,
      deviceId: device.deviceId,
      name: device.name,
      location: device.location,
      tankHeightCm: device.tankHeightCm,
      minDistanceCm: device.minDistanceCm,
      maxDistanceCm: device.maxDistanceCm,
      status: dynamicStatus,
      lastSeenAt: device.lastSeenAt,
      createdAt: device.createdAt,
      updatedAt: device.updatedAt,
      latestReading,
      configuration: device.configuration,
    };
  }
}

export const deviceService = new DeviceService();
