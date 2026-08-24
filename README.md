# 💧 Smart Water Tank Monitoring IoT Backend

A production-quality, modular, and simple Node.js & TypeScript backend for an ESP32-powered Smart Water Tank Monitoring IoT system.

Built with **Fastify**, **Prisma ORM (PostgreSQL)**, **MQTT.js (HiveMQ Cloud TLS)**, **Zod**, and **Vitest**.

---

## 🌟 System Architecture

```
ESP32 (HC-SR04, Flow Sensor, DHT22, Buzzer)
       │
       │ (MQTT TLS Port 8883)
       ▼
HiveMQ Cloud Broker (Topic: water-tank/+/telemetry)
       │
       ▼
MQTT Ingestion Service (Auto-reconnect, Zod validation, Rejection logging)
       │
       ├──► PostgreSQL (Prisma ORM)
       │       - Device Registry
       │       - Sensor Readings
       │       - Device Configurations
       │       - System & Audit Logs
       │
       ├──► Analytics & Behavioral Pattern Engine
       │       - Linear Regression (Estimated Time Until Empty/Full)
       │       - Hourly Usage Profiling (Peak / Low windows)
       │       - Rapid Drop & Flow Anomaly Detection
       │
       ▼
Fastify REST API & Swagger UI (/docs)
       │
       ▼
Next.js Frontend Dashboard
```

---

## 🚀 Key Features

* **Secure TLS MQTT Ingestion**: Connects securely to HiveMQ Cloud over port 8883 with automatic reconnection and event logging.
* **Strict Payload Validation**: Zod schema validates every telemetry message, rejecting malformed, negative, or `NaN` values before DB insertion.
* **Dynamic Device Health**: Real-time status evaluation based on `lastSeenAt` (`ONLINE` $\le 30$s, `WARNING` $30\text{s}-120\text{s}$, `OFFLINE` $> 120\text{s}$).
* **Transparent Analytics**:
  * Moving-window linear regression for slope (%/hour) and time until empty/full estimation.
  * Behavioral pattern detection (typical vs peak usage hours e.g. `17:00 - 20:00`).
  * Actionable anomaly alerts for sudden drops and excessive flow rates.
* **Remote Device Configuration**: REST endpoint (`PUT /api/devices/:deviceId/config`) persists thresholds and broadcasts JSON configuration updates to the ESP32 via MQTT.
* **OpenAPI / Swagger Documentation**: Interactive API documentation at `/docs`.
* **Zero Secrets in Code**: 100% environment-driven configuration with sanitized error logging.
* **Ready for Render Deployment**: Native support for `0.0.0.0` binding, `process.env.PORT`, and `/health` probes.

---

## 📋 Prerequisites

* **Node.js**: v18+ (tested on Node v20/v24)
* **npm**: v9+
* **PostgreSQL Database**: Local or Cloud (e.g. Neon, Supabase, Render PostgreSQL)
* **HiveMQ Cloud Account**: Free cluster credentials

---

## 🛠️ Step-by-Step Local Setup

### 1. Clone & Install Dependencies

```bash
git clone <your-repo-url>
cd smart-water-tank
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the root directory:

```bash
cp .env.example .env
```

Edit `.env` with your database and HiveMQ Cloud credentials:

```env
# Server Configuration
PORT=3000
NODE_ENV=development
CORS_ORIGIN=*

# PostgreSQL Database Connection URL
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/smart_water_tank?schema=public"

# HiveMQ Cloud MQTT Broker (TLS Port 8883)
MQTT_HOST=81d49cd6293e45d984b50aa7bb46f779.s1.eu.hivemq.cloud
MQTT_PORT=8883
MQTT_USERNAME=your_hivemq_username
MQTT_PASSWORD=your_hivemq_password
MQTT_TOPIC=water-tank/+/telemetry

# Device Health Thresholds (in seconds)
ONLINE_THRESHOLD_SECONDS=30
WARNING_THRESHOLD_SECONDS=120
```

### 3. Setup PostgreSQL & Prisma

Generate the Prisma client:

```bash
npm run prisma:generate
```

Push schema to your PostgreSQL database:

```bash
npm run prisma:push
```

*(For production migrations with history, use `npm run prisma:migrate`)*

### 4. Start the Backend Server

**Development mode (auto-reloading):**

```bash
npm run dev
```

**Production build and run:**

```bash
npm run build
npm start
```

The server will be available at:
* REST API: `http://localhost:3000`
* Swagger OpenAPI Docs: `http://localhost:3000/docs`
* Health Check: `http://localhost:3000/health`

---

## 🧪 Testing & Simulation

### Running Automated Tests

Run the full Vitest suite (unit tests and integration tests):

```bash
npm test
```

### Simulating ESP32 IoT Telemetry

To test the backend without a physical ESP32 connected, use the built-in simulator:

```bash
npm run simulate:mqtt
```

This simulator:
1. Connects to HiveMQ Cloud over TLS (`mqtts://`).
2. Periodically publishes realistic telemetry payloads (`waterLevel`, `distance`, `flowRate`, `temperature`, `humidity`).
3. Subscribes to `water-tank/001/config` and logs remote configuration changes sent from the backend REST API.

---

## 📡 REST API Reference

Interactive API docs and testing sandbox are available at `http://localhost:3000/docs`.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Render & system health check (DB + MQTT status) |
| `GET` | `/api/devices` | List all registered devices with health status & latest reading |
| `GET` | `/api/devices/:deviceId` | Get single device details, health, configuration, and latest reading |
| `GET` | `/api/devices/:deviceId/readings` | Paginated historical telemetry (`from`, `to`, `limit`, `offset`) |
| `GET` | `/api/devices/:deviceId/readings/latest` | Get the most recent sensor reading |
| `GET` | `/api/devices/:deviceId/statistics` | Min/Max/Avg stats for water level, flow, temp, humidity (`1h`, `6h`, `24h`, `7d`, `30d`) |
| `GET` | `/api/devices/:deviceId/analytics` | Trend analysis, regression prediction (time to empty/full), behavioral patterns & anomalies |
| `GET` | `/api/devices/:deviceId/alerts` | List recent threshold breaches, rapid drops, and warnings |
| `GET` | `/api/devices/:deviceId/logs` | Paginated system execution and audit logs |
| `GET` | `/api/devices/:deviceId/config` | Retrieve current device thresholds and publish interval |
| `PUT` | `/api/devices/:deviceId/config` | Update thresholds and broadcast update over MQTT to ESP32 |

---

## 🌐 Deploying to Render (Free Web Service)

1. **Push your repository** to GitHub or GitLab.
2. Log in to [Render](https://render.com) and click **New + > Web Service**.
3. Connect your GitHub repository.
4. Set the following build settings:
   * **Runtime**: `Node`
   * **Build Command**: `npm install && npm run prisma:generate && npm run build`
   * **Start Command**: `npm start`
5. Under **Environment Variables**, add:
   * `NODE_ENV`: `production`
   * `DATABASE_URL`: Your production PostgreSQL connection string
   * `MQTT_HOST`: `81d49cd6293e45d984b50aa7bb46f779.s1.eu.hivemq.cloud`
   * `MQTT_PORT`: `8883`
   * `MQTT_USERNAME`: Your HiveMQ Cloud username
   * `MQTT_PASSWORD`: Your HiveMQ Cloud password
   * `MQTT_TOPIC`: `water-tank/+/telemetry`
   * `ONLINE_THRESHOLD_SECONDS`: `30`
   * `WARNING_THRESHOLD_SECONDS`: `120`
6. Set the **Health Check Path** to `/health`.
7. Click **Create Web Service**.

Render will automatically inject `PORT`, build the TypeScript code, and start the service binding on `0.0.0.0:$PORT`.

---

## 📄 License

This project is licensed under the ISC License.
