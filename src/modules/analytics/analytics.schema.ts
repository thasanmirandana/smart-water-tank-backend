export interface HourlyUsagePattern {
  hour: number; // 0 - 23
  formattedHour: string; // "17:00 - 18:00"
  avgFlowRate: number;
  avgWaterLevelDrop: number;
  readingCount: number;
}

export interface BehavioralInsights {
  peakUsagePeriod: string; // e.g. "17:00 - 20:00"
  lowUsagePeriod: string; // e.g. "01:00 - 05:00"
  hourlyPatterns: HourlyUsagePattern[];
  insights: string[];
}

export interface AnomalyReport {
  hasAnomaly: boolean;
  anomalies: Array<{
    type: 'RAPID_DRAIN' | 'UNUSUAL_FLOW' | 'TEMPERATURE_EXTREME' | 'LEVEL_SPIKE';
    severity: 'LOW' | 'MEDIUM' | 'HIGH';
    description: string;
    detectedAt: Date;
    details?: Record<string, unknown>;
  }>;
}

export interface DeviceAnalyticsReport {
  deviceId: string;
  generatedAt: Date;
  dataPointsAnalyzed: number;
  currentStatus: {
    waterLevel: number;
    flowRate: number;
    temperature: number;
    humidity: number;
    isLowWater: boolean;
    isHighWater: boolean;
  };
  trends: {
    waterLevel: {
      trend: 'DRAINING' | 'FILLING' | 'STABLE';
      slopePerHour: number;
      rSquared: number;
      estimatedHoursUntilEmpty: number | null | 'INSUFFICIENT_DATA';
      estimatedHoursUntilFull: number | null | 'INSUFFICIENT_DATA';
      description: string;
    };
    flowRate: {
      current: number;
      average: number;
      state: 'NO_FLOW' | 'MODERATE_FLOW' | 'HIGH_FLOW';
    };
    temperature: {
      current: number;
      average: number;
      trend: 'RISING' | 'FALLING' | 'STABLE';
    };
  };
  anomalies: AnomalyReport;
  behavioralPatterns: BehavioralInsights;
}
