import { prisma } from '../../database/prisma.js';
import { calculateWaterLevelPrediction, calculateStatistics } from '../../utils/math.js';
import {
  DeviceAnalyticsReport,
  BehavioralInsights,
  HourlyUsagePattern,
  AnomalyReport,
} from './analytics.schema.js';

export class AnalyticsService {
  /**
   * Generates a comprehensive analytics report including trends, linear regression,
   * anomaly detection, and behavioral usage patterns for a device.
   */
  public async getDeviceAnalytics(deviceId: string): Promise<DeviceAnalyticsReport | null> {
    const device = await prisma.device.findUnique({
      where: { deviceId },
      include: {
        configuration: true,
      },
    });

    if (!device) {
      return null;
    }

    const config = device.configuration || {
      lowWaterThreshold: 20.0,
      highWaterThreshold: 90.0,
      publishIntervalSeconds: 10,
    };

    // 1. Fetch historical readings for past 7 days (ordered oldest to newest for linear analysis)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const readings = await prisma.sensorReading.findMany({
      where: {
        deviceId,
        timestamp: {
          gte: sevenDaysAgo,
        },
      },
      orderBy: { timestamp: 'asc' },
    });

    // If no readings exist
    if (readings.length === 0) {
      return this.createEmptyAnalyticsReport(deviceId, config);
    }

    const latestReading = readings[readings.length - 1];

    // 2. Linear Regression & Water Level Trend (using recent window, up to past 24 hours or last 200 readings)
    const recentWindow = readings.slice(-200);
    const timeSeriesPoints = recentWindow.map((r) => ({
      timestamp: r.timestamp,
      value: r.waterLevel,
    }));

    const prediction = calculateWaterLevelPrediction(timeSeriesPoints, latestReading.waterLevel, 3);

    // Build human-readable description for water level trend
    let waterTrendDesc = 'Water level is relatively stable.';
    if (prediction.trend === 'DRAINING') {
      const dropRate = Math.abs(prediction.slopePerHour);
      if (typeof prediction.estimatedHoursUntilEmpty === 'number') {
        waterTrendDesc = `Water level decreasing at ~${dropRate}%/hour. Estimated time until empty: ${prediction.estimatedHoursUntilEmpty} hours.`;
      } else {
        waterTrendDesc = `Water level decreasing at ~${dropRate}%/hour. (Insufficient data to predict empty time).`;
      }
    } else if (prediction.trend === 'FILLING') {
      const fillRate = prediction.slopePerHour;
      if (typeof prediction.estimatedHoursUntilFull === 'number') {
        waterTrendDesc = `Water level increasing (filling) at ~${fillRate}%/hour. Estimated time until full: ${prediction.estimatedHoursUntilFull} hours.`;
      } else {
        waterTrendDesc = `Water level increasing at ~${fillRate}%/hour.`;
      }
    }

    // 3. Flow Rate Analysis
    const allFlowRates = readings.map((r) => r.flowRate);
    const flowStats = calculateStatistics(allFlowRates);
    let flowState: 'NO_FLOW' | 'MODERATE_FLOW' | 'HIGH_FLOW' = 'NO_FLOW';
    if (latestReading.flowRate > 30) {
      flowState = 'HIGH_FLOW';
    } else if (latestReading.flowRate > 0.5) {
      flowState = 'MODERATE_FLOW';
    }

    // 4. Temperature Analysis
    const allTemps = readings.map((r) => r.temperature);
    const tempStats = calculateStatistics(allTemps);
    let tempTrend: 'RISING' | 'FALLING' | 'STABLE' = 'STABLE';
    if (readings.length >= 5) {
      const recentTemps = readings.slice(-5).map((r) => r.temperature);
      const firstRecent = recentTemps[0];
      const lastRecent = recentTemps[recentTemps.length - 1];
      if (lastRecent - firstRecent > 1.5) tempTrend = 'RISING';
      else if (firstRecent - lastRecent > 1.5) tempTrend = 'FALLING';
    }

    // 5. Anomaly Detection
    const anomalies = this.detectAnomalies(readings);

    // 6. Behavioral Pattern Detection
    const behavioralPatterns = this.analyzeBehavioralPatterns(readings, prediction.slopePerHour);

    return {
      deviceId,
      generatedAt: new Date(),
      dataPointsAnalyzed: readings.length,
      currentStatus: {
        waterLevel: latestReading.waterLevel,
        flowRate: latestReading.flowRate,
        temperature: latestReading.temperature,
        humidity: latestReading.humidity,
        isLowWater: latestReading.waterLevel <= config.lowWaterThreshold,
        isHighWater: latestReading.waterLevel >= config.highWaterThreshold,
      },
      trends: {
        waterLevel: {
          trend: prediction.trend,
          slopePerHour: prediction.slopePerHour,
          rSquared: prediction.rSquared,
          estimatedHoursUntilEmpty: prediction.estimatedHoursUntilEmpty,
          estimatedHoursUntilFull: prediction.estimatedHoursUntilFull,
          description: waterTrendDesc,
        },
        flowRate: {
          current: latestReading.flowRate,
          average: flowStats.avg,
          state: flowState,
        },
        temperature: {
          current: latestReading.temperature,
          average: tempStats.avg,
          trend: tempTrend,
        },
      },
      anomalies,
      behavioralPatterns,
    };
  }

  /**
   * Scans recent readings for rapid drops, extreme sensor values, and abnormal flow rates
   */
  private detectAnomalies(
    readings: Array<{
      waterLevel: number;
      flowRate: number;
      temperature: number;
      timestamp: Date;
    }>
  ): AnomalyReport {
    const anomalies: AnomalyReport['anomalies'] = [];

    if (readings.length < 2) {
      return { hasAnomaly: false, anomalies: [] };
    }

    // Scan backwards from most recent readings
    const checkCount = Math.min(readings.length - 1, 30);
    for (let i = readings.length - 1; i > readings.length - 1 - checkCount; i--) {
      const current = readings[i];
      const prev = readings[i - 1];

      const timeDiffMinutes =
        (new Date(current.timestamp).getTime() - new Date(prev.timestamp).getTime()) / (1000 * 60);

      // Rapid drop anomaly: water level dropped by >= 15% within 10 minutes
      if (timeDiffMinutes <= 10 && prev.waterLevel - current.waterLevel >= 15) {
        anomalies.push({
          type: 'RAPID_DRAIN',
          severity: 'HIGH',
          description: `Rapid water level drop detected (${(prev.waterLevel - current.waterLevel).toFixed(1)}% in ${Math.round(timeDiffMinutes)} min) without proportional flow.`,
          detectedAt: current.timestamp,
          details: { drop: prev.waterLevel - current.waterLevel, durationMinutes: timeDiffMinutes },
        });
      }

      // Unusual flow anomaly
      if (current.flowRate > 40) {
        anomalies.push({
          type: 'UNUSUAL_FLOW',
          severity: 'MEDIUM',
          description: `High flow rate peak of ${current.flowRate} L/min detected.`,
          detectedAt: current.timestamp,
          details: { flowRate: current.flowRate },
        });
      }

      // Extreme temperature
      if (current.temperature > 55 || current.temperature < -10) {
        anomalies.push({
          type: 'TEMPERATURE_EXTREME',
          severity: 'MEDIUM',
          description: `Abnormal ambient temperature of ${current.temperature}°C detected.`,
          detectedAt: current.timestamp,
          details: { temperature: current.temperature },
        });
      }
    }

    // Deduplicate by type if detected within the same hour
    const uniqueAnomalies = anomalies.filter(
      (anomaly, index, self) =>
        index === self.findIndex((a) => a.type === anomaly.type)
    );

    return {
      hasAnomaly: uniqueAnomalies.length > 0,
      anomalies: uniqueAnomalies,
    };
  }

  /**
   * Groups historical telemetry into 24 hour blocks to determine peak/low periods
   * and detect behavioural anomalies.
   */
  private analyzeBehavioralPatterns(
    readings: Array<{
      waterLevel: number;
      flowRate: number;
      timestamp: Date;
    }>,
    currentSlopePerHour: number
  ): BehavioralInsights {
    const hourlyBuckets: { [hour: number]: { flowSum: number; dropSum: number; count: number } } = {};

    for (let h = 0; h < 24; h++) {
      hourlyBuckets[h] = { flowSum: 0, dropSum: 0, count: 0 };
    }

    for (let i = 1; i < readings.length; i++) {
      const prev = readings[i - 1];
      const curr = readings[i];
      const hour = new Date(curr.timestamp).getHours();

      const drop = Math.max(0, prev.waterLevel - curr.waterLevel);
      hourlyBuckets[hour].flowSum += curr.flowRate;
      hourlyBuckets[hour].dropSum += drop;
      hourlyBuckets[hour].count += 1;
    }

    const hourlyPatterns: HourlyUsagePattern[] = Object.keys(hourlyBuckets).map((key) => {
      const h = Number(key);
      const b = hourlyBuckets[h];
      const nextH = (h + 1) % 24;
      const formattedHour = `${String(h).padStart(2, '0')}:00 - ${String(nextH).padStart(2, '0')}:00`;

      return {
        hour: h,
        formattedHour,
        avgFlowRate: b.count > 0 ? Number((b.flowSum / b.count).toFixed(2)) : 0,
        avgWaterLevelDrop: b.count > 0 ? Number((b.dropSum / b.count).toFixed(2)) : 0,
        readingCount: b.count,
      };
    });

    // Find peak 3-hour window
    let maxFlowWindow = 0;
    let peakStartHour = 17; // default evening
    for (let h = 0; h < 24; h++) {
      const h1 = hourlyPatterns[h].avgFlowRate + hourlyPatterns[h].avgWaterLevelDrop;
      const h2 = hourlyPatterns[(h + 1) % 24].avgFlowRate + hourlyPatterns[(h + 1) % 24].avgWaterLevelDrop;
      const h3 = hourlyPatterns[(h + 2) % 24].avgFlowRate + hourlyPatterns[(h + 2) % 24].avgWaterLevelDrop;
      const windowSum = h1 + h2 + h3;
      if (windowSum > maxFlowWindow) {
        maxFlowWindow = windowSum;
        peakStartHour = h;
      }
    }

    // Find low 3-hour window
    let minFlowWindow = Infinity;
    let lowStartHour = 1; // default night
    for (let h = 0; h < 24; h++) {
      const h1 = hourlyPatterns[h].avgFlowRate + hourlyPatterns[h].avgWaterLevelDrop;
      const h2 = hourlyPatterns[(h + 1) % 24].avgFlowRate + hourlyPatterns[(h + 1) % 24].avgWaterLevelDrop;
      const h3 = hourlyPatterns[(h + 2) % 24].avgFlowRate + hourlyPatterns[(h + 2) % 24].avgWaterLevelDrop;
      const windowSum = h1 + h2 + h3;
      if (windowSum < minFlowWindow) {
        minFlowWindow = windowSum;
        lowStartHour = h;
      }
    }

    const peakEndHour = (peakStartHour + 3) % 24;
    const lowEndHour = (lowStartHour + 3) % 24;

    const peakUsagePeriod = `${String(peakStartHour).padStart(2, '0')}:00 - ${String(peakEndHour).padStart(2, '0')}:00`;
    const lowUsagePeriod = `${String(lowStartHour).padStart(2, '0')}:00 - ${String(lowEndHour).padStart(2, '0')}:00`;

    // Generate actionable insights
    const insights: string[] = [];
    if (readings.length >= 10) {
      insights.push(`Water consumption is highest between ${peakUsagePeriod}.`);
      insights.push(`Water consumption is lowest between ${lowUsagePeriod}.`);

      // Check current hour consumption against baseline
      const currentHour = new Date().getHours();
      const currentHourAvg = hourlyPatterns[currentHour].avgWaterLevelDrop;
      if (currentSlopePerHour < -0.5 && Math.abs(currentSlopePerHour) > (currentHourAvg * 2.5 + 2)) {
        insights.push('Water level is decreasing faster than the normal daily pattern.');
      }

      // Check if consumption occurs during typical low usage period
      if (currentHour >= lowStartHour && currentHour < lowEndHour && currentSlopePerHour < -1.0) {
        insights.push('Unusual water usage detected during normally low-consumption hours.');
      }
    } else {
      insights.push('Collecting baseline telemetry to generate detailed behavioral usage patterns.');
    }

    return {
      peakUsagePeriod,
      lowUsagePeriod,
      hourlyPatterns,
      insights,
    };
  }

  private createEmptyAnalyticsReport(
    deviceId: string,
    config: { lowWaterThreshold: number; highWaterThreshold: number }
  ): DeviceAnalyticsReport {
    return {
      deviceId,
      generatedAt: new Date(),
      dataPointsAnalyzed: 0,
      currentStatus: {
        waterLevel: 0,
        flowRate: 0,
        temperature: 0,
        humidity: 0,
        isLowWater: true,
        isHighWater: false,
      },
      trends: {
        waterLevel: {
          trend: 'STABLE',
          slopePerHour: 0,
          rSquared: 0,
          estimatedHoursUntilEmpty: 'INSUFFICIENT_DATA',
          estimatedHoursUntilFull: 'INSUFFICIENT_DATA',
          description: 'No telemetry data available yet.',
        },
        flowRate: {
          current: 0,
          average: 0,
          state: 'NO_FLOW',
        },
        temperature: {
          current: 0,
          average: 0,
          trend: 'STABLE',
        },
      },
      anomalies: {
        hasAnomaly: false,
        anomalies: [],
      },
      behavioralPatterns: {
        peakUsagePeriod: '17:00 - 20:00',
        lowUsagePeriod: '01:00 - 05:00',
        hourlyPatterns: [],
        insights: ['No telemetry available yet to evaluate behavioral patterns.'],
      },
    };
  }
}

export const analyticsService = new AnalyticsService();
