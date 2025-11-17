# CoherenceLab

**Distributed Entropy Collection and Coherence Analysis Platform**

CoherenceLab is a multi-service research platform designed to collect random entropy samples from distributed devices and analyze them for patterns of randomness and potential coherence phenomena.

---

## 🎯 Overview

CoherenceLab enables researchers to:

1. **Collect** entropy samples from multiple distributed devices (IoT, mobile, desktop)
2. **Store** samples in a PostgreSQL database with automatic rolling-window management
3. **Archive** older data to Storj decentralized storage
4. **Analyze** collected entropy using statistical randomness tests
5. **Visualize** coherence patterns across time and space via a web dashboard

---

## 🏗️ Architecture

```mermaid
flowchart TB
    subgraph Devices["IoT Devices (Entropy Sources)"]
        D1[Device 1]
        D2[Device 2]
        D3[Device N]
    end

    subgraph Backend["Backend Collector (Node.js + Fastify)"]
        WS[WebSocket Handler]
        API[REST API]
        Stats[Statistics Service]
    end

    subgraph Storage["Data Storage"]
        PG[(PostgreSQL)]
        Hot["Hot Data
        ~150GB Rolling Window
        - entropy_samples"]
        Long["Long-Term Stats
        (Permanent)
        - chunk_analysis
        - device_timeslice_stats
        - coherence_stats"]
        PG --- Hot
        PG --- Long
    end

    subgraph Archive["Storj Decentralized Storage"]
        Chunks["4GB Data Chunks
        + .meta.json sidecars"]
    end

    subgraph Analysis["Analyzer Service (Python + FastAPI)"]
        Tests[Statistical Tests]
        Jobs[Job Queue]
    end

    subgraph UI["Web UI (React + Vite)"]
        Dash[Dashboard]
        Metrics[Long-Term Metrics]
    end

    D1 & D2 & D3 -->|"Entropy Samples"| WS
    WS --> Hot
    Hot -->|"4GB Chunks"| Chunks
    Hot -->|"Compute Stats"| Stats
    Stats --> Long
    API --> Long
    API --> Hot
    Metrics -->|"Query"| API
    Dash -->|"Query"| API
    Hot <--> Tests
    Chunks <-.->|"Re-analysis"| Tests
    Tests --> Long
```

### Services

- **Backend Collector** (TypeScript + Node.js + Fastify)
  - User authentication (JWT with HTTP-only cookies)
  - Device management with secure token generation
  - Real-time entropy ingestion via WebSocket
  - Rolling window maintenance (configurable, default 150GB)
  - Storj archival (4GB chunks with metadata sidecars)
  - **Long-term statistics computation**
  - **Metrics API** for historical data access

- **Analyzer** (Python + FastAPI)
  - Statistical randomness tests (NIST SP 800-22 based)
  - Autocorrelation analysis (temporal patterns)
  - Cross-correlation (spatial coherence detection)
  - Job queue management
  - Support for re-analysis from Storj archives

- **Web UI** (React + TypeScript + Vite)
  - User dashboard with real-time device status
  - Device management and configuration
  - Analysis job creation and monitoring
  - Results visualization
  - **Long-term metrics exploration**

### Data Persistence Strategy

CoherenceLab implements a **dual-layer data architecture**:

1. **Hot Layer** (PostgreSQL Rolling Window)
   - Raw entropy samples: ~150GB (configurable via `MAX_DB_SIZE_GB`)
   - Automatic pruning of oldest data
   - Fast queries for recent data
   - Partitioned by timestamp for efficient deletion

2. **Long-Term Layer** (PostgreSQL + Storj)
   - **Statistical summaries** persist indefinitely in PostgreSQL:
     - `chunk_analysis`: Per-chunk statistics
     - `device_timeslice_stats`: Device metrics over time buckets
     - `coherence_stats`: Cross-device correlation measurements
   - **Raw data archives** on Storj:
     - 4GB chunks with `.meta.json` sidecar files
     - Catalog reconstructable from sidecar metadata
     - Enables deep re-analysis without raw data in database

This approach provides:
- ✅ Fast access to recent data
- ✅ Long-term statistical trends without storage bloat
- ✅ Ability to re-analyze historical data from archives
- ✅ Disaster recovery via Storj metadata sidecars

---

## 🚀 Quick Start

### Prerequisites

- **Docker** and **Docker Compose** (recommended)
- OR:
  - Node.js 20+
  - Python 3.11+
  - PostgreSQL 16+

### Option 1: Docker (Recommended)

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/CoherenceLab.git
   cd CoherenceLab
   ```

2. **Set up environment variables**
   ```bash
   cp .env.example .env
   # Edit .env with your settings
   ```

3. **Start all services**
   ```bash
   docker-compose up -d
   ```

4. **Access the application**
   - Web UI: http://localhost
   - Backend API: http://localhost:3000
   - Analyzer API: http://localhost:8000

5. **Create your first user**
   - Navigate to http://localhost/signup
   - Create an account
   - Add a device and get your device token

### Option 2: Local Development

#### 1. Database Setup

```bash
# Start PostgreSQL (via Docker for development)
docker-compose -f docker-compose.dev.yml up -d
```

#### 2. Backend Collector

```bash
cd apps/backend-collector

# Install dependencies
npm install

# Generate Prisma client
npx prisma generate

# Run migrations
npx prisma migrate dev

# Start development server
npm run dev
```

#### 3. Analyzer Service

```bash
cd apps/analyzer

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Start development server
uvicorn src.main:app --reload --port 8000
```

#### 4. Web Frontend

```bash
cd apps/web

# Install dependencies
npm install

# Start development server
npm run dev
```

---

## 📝 Configuration

### Environment Variables

Key configuration variables (see `.env.example` for full list):

**Database:**
```env
DATABASE_URL=postgresql://coherence:coherence@localhost:5432/coherencelab
```

**Backend:**
```env
PORT=3000
JWT_SECRET=your-super-secret-jwt-key
CORS_ORIGIN=http://localhost:5173
```

**Storj (Optional):**
```env
STORJ_ACCESS_GRANT=your-storj-access-grant
STORJ_BUCKET=coherencelab-entropy
STORJ_CHUNK_SIZE_GB=4
```

**Rolling Window:**
```env
MAX_DB_SIZE_GB=150
MIN_RETENTION_DAYS=7
MAINTENANCE_INTERVAL_HOURS=1
```

**Analyzer:**
```env
ANALYZER_API_KEY=your-analyzer-api-key
```

---

## 🔧 Usage Guide

### 1. Register and Create a Device

1. Sign up at the web UI
2. Navigate to **Devices** → **Add Device**
3. Enter device name and type
4. Copy the **device token** (you'll need this for client setup)

### 2. Configure Sampling Profile

1. Open your device detail page
2. Create a sampling profile:
   - **Sample Rate**: e.g., 1.0 Hz (1 sample per second)
   - **Sample Size**: e.g., 1024 bytes
   - **Label**: "Primary entropy source"

### 3. Connect Your Entropy Source

Example WebSocket client (JavaScript):

```javascript
const WebSocket = require('ws');
const crypto = require('crypto');

const DEVICE_TOKEN = 'your-device-token-here';
const PROFILE_ID = 'your-profile-id-here';

const ws = new WebSocket(`ws://localhost:3000/ws/entropy?token=${DEVICE_TOKEN}`);

ws.on('open', () => {
  console.log('Connected to CoherenceLab');
});

ws.on('message', (data) => {
  const message = JSON.parse(data);
  console.log('Server:', message);

  if (message.type === 'auth_success') {
    // Start sending entropy samples
    setInterval(() => {
      // Generate random bytes (replace with your actual entropy source)
      const entropyBytes = crypto.randomBytes(1024);

      ws.send(JSON.stringify({
        timestamp: new Date().toISOString(),
        sequence: Date.now(),
        profileId: PROFILE_ID,
        bytes: entropyBytes.toString('base64'),
      }));
    }, 1000); // Send every second
  }
});
```

### 4. Run Analysis

1. Navigate to **Analysis** → **New Analysis**
2. Select date range
3. Choose tests:
   - **Frequency Test**: Basic randomness check
   - **Entropy Test**: Shannon entropy
   - **Runs Test**: Bit sequence patterns
   - **Autocorrelation**: Temporal patterns
   - **Cross-Correlation**: Spatial coherence between devices
4. Click **Create Job**
5. View results on the job detail page

---

## 📊 Statistical Tests

### Frequency (Monobit) Test
Tests whether the proportion of 1s and 0s is approximately equal (NIST SP 800-22).
- **Pass criteria**: p-value ≥ 0.01

### Entropy Test
Measures Shannon entropy to assess randomness.
- **Pass criteria**: Entropy ratio > 0.95

### Runs Test
Checks for expected number of uninterrupted sequences of identical bits.
- **Pass criteria**: p-value ≥ 0.01

### Autocorrelation Test
Detects patterns or periodicities within a single device's stream.
- **Pass criteria**: Max absolute correlation < 0.1

### Cross-Correlation Test
Measures correlation between different devices over shared time windows.
- **Pass criteria**: Max absolute correlation < 0.1
- **Research Interest**: Significant correlation may indicate coherence phenomena!

---

## 📈 Long-Term Metrics API

CoherenceLab provides dedicated API endpoints for querying historical statistics that persist beyond the rolling window. These metrics are computed automatically when chunks are archived and remain available indefinitely.

### Query Device History

Get timeslice statistics for a specific device:

```bash
GET /api/metrics/device/:deviceId?from=2025-01-01T00:00:00Z&to=2025-12-31T23:59:59Z
```

Response includes:
- Sample counts and byte counts per time bucket
- Entropy estimates
- Uniformity chi-square test results
- Runs test results (if available)
- Autocorrelation metrics (if available)

### Query Coherence Between Devices

Get cross-correlation statistics between two devices:

```bash
GET /api/metrics/coherence?deviceA={uuid}&deviceB={uuid}&from=2025-01-01T00:00:00Z&to=2025-12-31T23:59:59Z
```

Response includes:
- Pearson correlation coefficients over time
- Device-pair statistics
- Time-bucketed measurements

### Query Chunk Analysis

Get analysis results for archived chunks:

```bash
GET /api/metrics/chunks?from=2025-01-01T00:00:00Z&to=2025-12-31T23:59:59Z
```

Response includes:
- Chunk metadata (size, sample count, time range)
- Basic entropy and uniformity statistics
- Storj object keys for retrieval

### Device Summary Statistics

Get aggregated summary for a device:

```bash
GET /api/metrics/device/:deviceId/summary?from=2025-01-01T00:00:00Z&to=2025-12-31T23:59:59Z
```

Response includes:
- Total samples and bytes over period
- Average entropy
- Time range coverage
- Number of timeslices

### Global Summary

Get system-wide statistics:

```bash
GET /api/metrics/global/summary?from=2025-01-01T00:00:00Z&to=2025-12-31T23:59:59Z
```

Response includes:
- Count of device timeslices
- Count of coherence measurements
- Count of archived chunks

### Example Usage

```javascript
// Fetch device entropy over the past year
const response = await fetch(
  `/api/metrics/device/${deviceId}?` +
  `from=${new Date('2024-01-01').toISOString()}&` +
  `to=${new Date('2024-12-31').toISOString()}`,
  {
    credentials: 'include' // Include auth cookie
  }
);

const data = await response.json();

// Plot entropy over time
const entropyTimeSeries = data.stats.map(s => ({
  timestamp: s.bucketStart,
  entropy: s.entropyEstimate
}));
```

---

## 🗄️ Database Management

### Rolling Window

CoherenceLab automatically maintains a configurable rolling window (default ~150GB):

1. **Hourly maintenance job** checks database size
2. When size exceeds `MAX_DB_SIZE_GB` (default 150):
   - Oldest **archived** samples (linked to Storj) are deleted
   - Only samples older than `MIN_RETENTION_DAYS` (default 7) are eligible
3. **VACUUM** runs to reclaim disk space
4. **Long-term statistics are never deleted** - only raw samples

Configuration via environment variables:
```env
MAX_DB_SIZE_GB=150        # Maximum database size before pruning
MIN_RETENTION_DAYS=7      # Minimum retention period
MAINTENANCE_INTERVAL_HOURS=1  # How often to check
```

### Storj Archival with Sidecar Metadata

1. Samples are appended to a local spool file as they arrive
2. When spool reaches **4GB**, it's uploaded to Storj:
   - **Data chunk**: `coherencelab/chunks/YYYY/MM/DD/chunk_{uuid}.bin`
   - **Metadata sidecar**: Same path + `.meta.json`
3. Sidecar contains:
   - Chunk ID, timestamps, device IDs, sample count
   - Basic statistics (entropy estimate, ones fraction)
   - Enables catalog reconstruction without database
4. Database records are updated with `storj_chunk_id`
5. **Statistics are computed** for the chunk (stored in `chunk_analysis`, `device_timeslice_stats`, `coherence_stats`)
6. Local spool file is kept for 24h then deleted

To retrieve archived data:
```sql
-- Find Storj chunks for a time range
SELECT * FROM storj_chunks
WHERE min_timestamp >= '2025-01-01'
  AND max_timestamp <= '2025-01-31';

-- Get analysis for those chunks
SELECT ca.* FROM chunk_analysis ca
JOIN storj_chunks sc ON ca.chunk_id = sc.id
WHERE sc.min_timestamp >= '2025-01-01';

-- Get device statistics even after raw data is purged
SELECT * FROM device_timeslice_stats
WHERE device_id = 'your-device-id'
  AND bucket_start >= '2025-01-01';
```

---

## 🐳 Docker Commands

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop all services
docker-compose down

# Rebuild after code changes
docker-compose up -d --build

# Run database migrations
docker-compose exec backend-collector npx prisma migrate deploy

# Access PostgreSQL
docker-compose exec postgres psql -U coherence -d coherencelab
```

---

## 🧪 Development

### Project Structure

```
CoherenceLab/
├── apps/
│   ├── backend-collector/    # Node.js backend
│   ├── analyzer/              # Python analyzer
│   └── web/                   # React frontend
├── packages/
│   └── shared/                # Shared types
├── docker-compose.yml
└── README.md
```

### Running Tests

```bash
# Backend (TODO: Add tests)
cd apps/backend-collector
npm run test

# Analyzer (TODO: Add tests)
cd apps/analyzer
pytest

# Frontend (TODO: Add tests)
cd apps/web
npm run test
```

### Database Migrations

```bash
cd apps/backend-collector

# Create new migration
npx prisma migrate dev --name your_migration_name

# Apply migrations in production
npx prisma migrate deploy

# Open Prisma Studio (GUI)
npx prisma studio
```

---

## 🔐 Security Considerations

- **Device Tokens**: Treat as secrets. Rotate if compromised.
- **JWT Secret**: Use a strong random secret in production.
- **HTTPS**: Use reverse proxy (nginx, Caddy) with SSL/TLS.
- **API Keys**: Change default analyzer API key.
- **Database**: Restrict PostgreSQL network access.
- **Storj**: Keep access grants secure and scoped.

---

## 📈 Scaling Considerations

For high-volume deployments:

1. **Horizontal Scaling**:
   - Run multiple backend collector instances behind a load balancer
   - Use sticky sessions for WebSocket connections

2. **Database Optimization**:
   - Enable PostgreSQL partitioning on `entropy_samples` by timestamp
   - Use read replicas for analyzer queries

3. **Caching**:
   - Add Redis for session management and hot data

4. **Queue System**:
   - Replace in-memory jobs with RabbitMQ or Redis Queue
   - Run analyzer workers in separate containers

5. **Monitoring**:
   - Add Prometheus metrics
   - Set up Grafana dashboards
   - Configure alerting (PagerDuty, Slack)

---

## 🛣️ Roadmap

### MVP (Current)
- [x] User authentication
- [x] Device management
- [x] WebSocket entropy ingestion
- [x] PostgreSQL storage with rolling window
- [x] Storj integration (skeleton)
- [x] Basic randomness tests
- [x] Cross-correlation analysis
- [x] Web dashboard

### Future Enhancements
- [ ] Real-time charts and visualizations
- [ ] Geographic heatmaps for spatial coherence
- [ ] Advanced statistical tests (FFT, spectral analysis)
- [ ] Export analysis results (CSV, PDF)
- [ ] Mobile apps (iOS, Android)
- [ ] Multi-user collaboration features
- [ ] API rate limiting
- [ ] Comprehensive test coverage
- [ ] Performance benchmarking
- [ ] Admin dashboard

---

## 📜 License

MIT License - See LICENSE file for details

---

## 🤝 Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## 📧 Contact

For questions, issues, or research collaboration:
- GitHub Issues: [https://github.com/yourusername/CoherenceLab/issues](https://github.com/yourusername/CoherenceLab/issues)

---

## 🙏 Acknowledgments

- NIST SP 800-22 for randomness testing frameworks
- Storj for decentralized storage
- The open-source community

---

**Happy researching! 🔬**
