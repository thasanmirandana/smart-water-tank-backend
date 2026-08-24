/**
 * Represents a 2D data point with timestamp (in hours or ms) and value
 */
export interface TimeSeriesPoint {
  timestamp: Date | number;
  value: number;
}

export interface LinearRegressionResult {
  slopePerHour: number; // rate of change in percentage points per hour
  intercept: number;
  rSquared: number;
  trend: 'DRAINING' | 'FILLING' | 'STABLE';
  estimatedHoursUntilEmpty: number | null | 'INSUFFICIENT_DATA';
  estimatedHoursUntilFull: number | null | 'INSUFFICIENT_DATA';
}

/**
 * Calculates transparent moving-window linear regression over time-series points.
 * Points must have timestamp (Date or ms) and numeric value (e.g. waterLevel percentage).
 * 
 * @param points Array of TimeSeriesPoint ordered by time
 * @param currentWaterLevel Current water level percentage (0 - 100)
 * @param minPointsRequired Minimum points to consider data sufficient (default 3)
 */
export function calculateWaterLevelPrediction(
  points: TimeSeriesPoint[],
  currentWaterLevel: number,
  minPointsRequired = 3
): LinearRegressionResult {
  if (!points || points.length < minPointsRequired) {
    return {
      slopePerHour: 0,
      intercept: currentWaterLevel,
      rSquared: 0,
      trend: 'STABLE',
      estimatedHoursUntilEmpty: 'INSUFFICIENT_DATA',
      estimatedHoursUntilFull: 'INSUFFICIENT_DATA',
    };
  }

  // Convert timestamps to hours relative to the first point
  const firstTime = new Date(points[0].timestamp).getTime();
  const lastTime = new Date(points[points.length - 1].timestamp).getTime();
  const timeSpanHours = (lastTime - firstTime) / (1000 * 60 * 60);

  // If all points occurred within less than 30 seconds, not enough time span for rate prediction
  if (timeSpanHours < 30 / 3600) {
    return {
      slopePerHour: 0,
      intercept: currentWaterLevel,
      rSquared: 0,
      trend: 'STABLE',
      estimatedHoursUntilEmpty: 'INSUFFICIENT_DATA',
      estimatedHoursUntilFull: 'INSUFFICIENT_DATA',
    };
  }

  const n = points.length;
  let sumT = 0;
  let sumY = 0;
  let sumTY = 0;
  let sumT2 = 0;
  let sumY2 = 0;

  for (const pt of points) {
    const t = (new Date(pt.timestamp).getTime() - firstTime) / (1000 * 60 * 60); // hours
    const y = pt.value;

    sumT += t;
    sumY += y;
    sumTY += t * y;
    sumT2 += t * t;
    sumY2 += y * y;
  }

  const denominator = n * sumT2 - sumT * sumT;
  if (Math.abs(denominator) < 1e-10) {
    return {
      slopePerHour: 0,
      intercept: currentWaterLevel,
      rSquared: 0,
      trend: 'STABLE',
      estimatedHoursUntilEmpty: 'INSUFFICIENT_DATA',
      estimatedHoursUntilFull: 'INSUFFICIENT_DATA',
    };
  }

  const slope = (n * sumTY - sumT * sumY) / denominator;
  const intercept = (sumY - slope * sumT) / n;

  // Calculate R-squared (coefficient of determination)
  const yMean = sumY / n;
  let ssTot = 0;
  let ssRes = 0;

  for (const pt of points) {
    const t = (new Date(pt.timestamp).getTime() - firstTime) / (1000 * 60 * 60);
    const y = pt.value;
    const yPred = slope * t + intercept;
    ssTot += Math.pow(y - yMean, 2);
    ssRes += Math.pow(y - yPred, 2);
  }

  const rSquared = ssTot === 0 ? 1 : Math.max(0, 1 - ssRes / ssTot);
  const roundedSlope = Number(slope.toFixed(2));

  // Determine trend: draining, filling, or stable
  let trend: 'DRAINING' | 'FILLING' | 'STABLE' = 'STABLE';
  if (roundedSlope < -0.1) {
    trend = 'DRAINING';
  } else if (roundedSlope > 0.1) {
    trend = 'FILLING';
  }

  let estimatedHoursUntilEmpty: number | null | 'INSUFFICIENT_DATA' = null;
  let estimatedHoursUntilFull: number | null | 'INSUFFICIENT_DATA' = null;

  if (trend === 'DRAINING') {
    // Current level decreasing at rate |slope| % / hr
    const hours = currentWaterLevel / Math.abs(roundedSlope);
    estimatedHoursUntilEmpty = Number(hours.toFixed(2));
  } else if (trend === 'FILLING') {
    // Current level increasing at rate slope % / hr
    const remainingTo100 = Math.max(0, 100 - currentWaterLevel);
    const hours = remainingTo100 / roundedSlope;
    estimatedHoursUntilFull = Number(hours.toFixed(2));
  }

  return {
    slopePerHour: roundedSlope,
    intercept: Number(intercept.toFixed(2)),
    rSquared: Number(rSquared.toFixed(4)),
    trend,
    estimatedHoursUntilEmpty,
    estimatedHoursUntilFull,
  };
}

/**
 * Calculates statistical summary for an array of numbers
 */
export function calculateStatistics(values: number[]) {
  if (!values || values.length === 0) {
    return {
      min: 0,
      max: 0,
      avg: 0,
      count: 0,
    };
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const sum = values.reduce((acc, val) => acc + val, 0);
  const avg = Number((sum / values.length).toFixed(2));

  return {
    min: Number(min.toFixed(2)),
    max: Number(max.toFixed(2)),
    avg,
    count: values.length,
  };
}
