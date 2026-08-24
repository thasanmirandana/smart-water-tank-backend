import mqtt, { IClientOptions } from 'mqtt';
import dotenv from 'dotenv';

dotenv.config();

const host = process.env.MQTT_HOST || '81d49cd6293e45d984b50aa7bb46f779.s1.eu.hivemq.cloud';
const port = Number(process.env.MQTT_PORT) || 8883;
const username = process.env.MQTT_USERNAME || '';
const password = process.env.MQTT_PASSWORD || '';
const deviceId = 'water-tank-001';
const telemetryTopic = `water-tank/001/telemetry`;
const configTopic = `water-tank/001/config`;

console.log(`📡 ESP32 Simulator connecting to mqtts://${host}:${port}...`);

const options: IClientOptions = {
  username,
  password,
  rejectUnauthorized: true,
  reconnectPeriod: 5000,
  clean: true,
  clientId: `esp32-sim-${Math.random().toString(16).substring(2, 8)}`,
};

const client = mqtt.connect(`mqtts://${host}:${port}`, options);

let currentWaterLevel = 85.0; // Start at 85%
let publishIntervalMs = 5000; // 5 seconds
let intervalTimer: NodeJS.Timeout | null = null;

function sendTelemetry() {
  // Simulate slow draining or consumption
  currentWaterLevel -= 0.25;
  if (currentWaterLevel <= 10.0) {
    currentWaterLevel = 95.0; // Refill
    console.log('🔄 Simulated Tank Refill occurred!');
  }

  const distance = Number((100 - currentWaterLevel).toFixed(1));
  const flowRate = Number((Math.random() * 3.5 + 0.5).toFixed(2));
  const temperature = Number((27.0 + Math.random() * 4.0).toFixed(1));
  const humidity = Number((65.0 + Math.random() * 10.0).toFixed(1));

  const payload = {
    deviceId,
    distance,
    waterLevel: Number(currentWaterLevel.toFixed(1)),
    flowRate,
    temperature,
    humidity,
    status: currentWaterLevel <= 20 ? 'WARNING' : 'NORMAL',
    timestamp: new Date().toISOString(),
  };

  client.publish(telemetryTopic, JSON.stringify(payload), { qos: 1 }, (err) => {
    if (err) {
      console.error('❌ Failed to publish telemetry:', err);
    } else {
      console.log(`📤 [${new Date().toLocaleTimeString()}] Sent Telemetry: Level=${payload.waterLevel}%, Flow=${payload.flowRate}L/min, Temp=${payload.temperature}°C`);
    }
  });
}

client.on('connect', () => {
  console.log('✅ ESP32 Simulator connected to HiveMQ Cloud MQTT Broker!');
  console.log(`📡 Subscribing to remote config topic: ${configTopic}`);

  client.subscribe(configTopic, (err) => {
    if (err) console.error('Subscription error:', err);
    else console.log(`👂 Listening for remote configuration updates on: ${configTopic}`);
  });

  console.log(`🚀 Starting periodic telemetry publication every ${publishIntervalMs / 1000}s...`);
  sendTelemetry();
  intervalTimer = setInterval(sendTelemetry, publishIntervalMs);
});

client.on('message', (topic, message) => {
  if (topic === configTopic) {
    console.log('⚙️ [CONFIG RECEIVED from Backend]:', message.toString());
    try {
      const config = JSON.parse(message.toString());
      if (config.publishIntervalSeconds) {
        publishIntervalMs = config.publishIntervalSeconds * 1000;
        console.log(`⏱️ Updating ESP32 publish interval to ${config.publishIntervalSeconds} seconds.`);
        if (intervalTimer) clearInterval(intervalTimer);
        intervalTimer = setInterval(sendTelemetry, publishIntervalMs);
      }
    } catch (e) {
      console.error('Invalid config payload received:', e);
    }
  }
});

client.on('error', (err) => {
  console.error('❌ MQTT Client Error:', err.message);
});
