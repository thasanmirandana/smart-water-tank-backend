import { prisma } from '../../database/prisma.js';
import { LogQuery } from './log.schema.js';

export class LogService {
  /**
   * Retrieves paginated system logs for a device or overall system
   */
  public async getDeviceLogs(deviceId: string, query: LogQuery) {
    const { limit, offset, level, eventType } = query;

    const whereClause: {
      deviceId?: string;
      level?: string;
      eventType?: string;
    } = {
      deviceId,
    };

    if (level) whereClause.level = level;
    if (eventType) whereClause.eventType = eventType;

    const [logs, total] = await Promise.all([
      prisma.systemLog.findMany({
        where: whereClause,
        orderBy: { timestamp: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.systemLog.count({
        where: whereClause,
      }),
    ]);

    return {
      deviceId,
      total,
      limit,
      offset,
      logs,
    };
  }

  /**
   * Retrieves recent abnormal events and threshold alerts for a device
   */
  public async getDeviceAlerts(deviceId: string, limit = 50) {
    const alertEventTypes = [
      'LOW_WATER_ALERT',
      'HIGH_WATER_ALERT',
      'UNUSUAL_FLOW_ANOMALY',
      'RAPID_DRAIN_ANOMALY',
      'SENSOR_DATA_REJECTED',
      'DEVICE_OFFLINE',
      'ALERT_TRIGGERED',
    ];

    const alerts = await prisma.systemLog.findMany({
      where: {
        deviceId,
        OR: [
          { eventType: { in: alertEventTypes } },
          { level: { in: ['WARN', 'ERROR'] } },
        ],
      },
      orderBy: { timestamp: 'desc' },
      take: limit,
    });

    return {
      deviceId,
      totalAlerts: alerts.length,
      alerts,
    };
  }
}

export const logService = new LogService();
