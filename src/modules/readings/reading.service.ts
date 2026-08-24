import { prisma } from '../../database/prisma.js';
import { calculateStatistics } from '../../utils/math.js';
import { ReadingQuery, ReadingStatistics } from './reading.schema.js';

export class ReadingService {
  /**
   * Retrieves paginated historical sensor readings for a specific device
   */
  public async getHistoricalReadings(deviceId: string, query: ReadingQuery) {
    const { from, to, limit, offset } = query;

    const whereClause: {
      deviceId: string;
      timestamp?: {
        gte?: Date;
        lte?: Date;
      };
    } = {
      deviceId,
    };

    if (from || to) {
      whereClause.timestamp = {};
      if (from) whereClause.timestamp.gte = new Date(from);
      if (to) whereClause.timestamp.lte = new Date(to);
    }

    const [readings, total] = await Promise.all([
      prisma.sensorReading.findMany({
        where: whereClause,
        orderBy: { timestamp: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.sensorReading.count({
        where: whereClause,
      }),
    ]);

    return {
      deviceId,
      total,
      limit,
      offset,
      readings,
    };
  }

  /**
   * Retrieves the most recent sensor reading for a specific device
   */
  public async getLatestReading(deviceId: string) {
    return prisma.sensorReading.findFirst({
      where: { deviceId },
      orderBy: { timestamp: 'desc' },
    });
  }

  /**
   * Computes min, max, avg statistics over a defined time range (1h, 6h, 24h, 7d, 30d)
   */
  public async getReadingStatistics(deviceId: string, range = '24h'): Promise<ReadingStatistics> {
    const now = new Date();
    const fromDate = new Date();

    switch (range) {
      case '1h':
        fromDate.setHours(now.getHours() - 1);
        break;
      case '6h':
        fromDate.setHours(now.getHours() - 6);
        break;
      case '24h':
        fromDate.setDate(now.getDate() - 1);
        break;
      case '7d':
        fromDate.setDate(now.getDate() - 7);
        break;
      case '30d':
        fromDate.setDate(now.getDate() - 30);
        break;
      default:
        fromDate.setDate(now.getDate() - 1);
        break;
    }

    const readings = await prisma.sensorReading.findMany({
      where: {
        deviceId,
        timestamp: {
          gte: fromDate,
          lte: now,
        },
      },
      select: {
        waterLevel: true,
        flowRate: true,
        temperature: true,
        humidity: true,
      },
    });

    const waterLevels = readings.map((r) => r.waterLevel);
    const flowRates = readings.map((r) => r.flowRate);
    const temperatures = readings.map((r) => r.temperature);
    const humidities = readings.map((r) => r.humidity);

    const waterLevelStats = calculateStatistics(waterLevels);
    const flowRateStats = calculateStatistics(flowRates);
    const tempStats = calculateStatistics(temperatures);
    const humidityStats = calculateStatistics(humidities);

    return {
      range,
      from: fromDate,
      to: now,
      totalReadings: readings.length,
      waterLevel: {
        min: waterLevelStats.min,
        max: waterLevelStats.max,
        avg: waterLevelStats.avg,
      },
      flowRate: {
        min: flowRateStats.min,
        max: flowRateStats.max,
        avg: flowRateStats.avg,
      },
      temperature: {
        min: tempStats.min,
        max: tempStats.max,
        avg: tempStats.avg,
      },
      humidity: {
        min: humidityStats.min,
        max: humidityStats.max,
        avg: humidityStats.avg,
      },
    };
  }
}

export const readingService = new ReadingService();
