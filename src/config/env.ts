import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  CORS_ORIGIN: z.string().default('*'),

  // PostgreSQL Database URL
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // HiveMQ Cloud MQTT Configuration
  MQTT_HOST: z.string().min(1, 'MQTT_HOST is required'),
  MQTT_PORT: z.coerce.number().default(8883),
  MQTT_USERNAME: z.string().min(1, 'MQTT_USERNAME is required'),
  MQTT_PASSWORD: z.string().min(1, 'MQTT_PASSWORD is required'),
  MQTT_TOPIC: z.string().default('water-tank/+/telemetry'),

  // Configurable Device Health Thresholds in seconds
  ONLINE_THRESHOLD_SECONDS: z.coerce.number().positive().default(30),
  WARNING_THRESHOLD_SECONDS: z.coerce.number().positive().default(120),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);

  if (result.success) {
    return result.data;
  }

  // If in test environment without full vars, provide safe fallbacks
  if (process.env.NODE_ENV === 'test') {
    return envSchema.parse({
      NODE_ENV: 'test',
      PORT: 3000,
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/smart_water_tank_test?schema=public',
      MQTT_HOST: 'localhost',
      MQTT_PORT: 8883,
      MQTT_USERNAME: 'test_user',
      MQTT_PASSWORD: 'test_password',
      MQTT_TOPIC: 'water-tank/+/telemetry',
      ONLINE_THRESHOLD_SECONDS: 30,
      WARNING_THRESHOLD_SECONDS: 120,
      ...process.env,
    });
  }

  console.error('❌ Invalid environment variables:');
  console.error(JSON.stringify(result.error.format(), null, 2));
  throw new Error('Environment variable validation failed');
}

export const env: Env = loadEnv();
