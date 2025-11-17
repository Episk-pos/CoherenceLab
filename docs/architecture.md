# CoherenceLab Architecture

This document provides detailed architectural views of the CoherenceLab distributed entropy research platform.

---

## Table of Contents

1. [System Overview](#system-overview)
2. [Data Flow](#data-flow)
3. [Data Retention Lifecycle](#data-retention-lifecycle)
4. [Module Responsibilities](#module-responsibilities)
5. [Database Schema](#database-schema)

---

## System Overview

### High-Level Component Architecture

The following diagram shows the major components of CoherenceLab and their relationships:

```mermaid
flowchart LR
    subgraph Devices["IoT Devices (Entropy Sources)"]
        D1[Raspberry Pi]
        D2[Android Device]
        D3[Linux Server]
    end

    subgraph Collector["Backend Collector (Node.js + Fastify)"]
        WS[WebSocket Handler]
        API[REST API]
        StatsService[Statistics Service]
        Maintenance[Maintenance Scheduler]
    end

    subgraph Storage["Storage Layer"]
        PG[(PostgreSQL)]
        Storj[Storj Network<br/>4GB Chunks + Metadata]
    end

    subgraph Analyzer["Analyzer Service (Python + FastAPI)"]
        Tests[Statistical Tests<br/>- Frequency<br/>- Entropy<br/>- Runs<br/>- Autocorrelation<br/>- Cross-Correlation]
        Queue[Job Queue]
    end

    subgraph WebUI["Web UI (React + Vite)"]
        Dashboard[Dashboard]
        DevMgmt[Device Management]
        Metrics[Long-Term Metrics]
        Analysis[Analysis Explorer]
    end

    Devices -->|WebSocket<br/>Entropy Samples| WS
    WebUI <-->|HTTP + REST| API

    WS --> PG
    API --> PG
    StatsService --> PG
    StatsService --> Storj
    Maintenance --> PG

    PG <--> Analyzer
    Storj <-.->|Re-analysis| Analyzer

    API -->|Metrics Query| Metrics
    Dashboard -->|Device Status| API

    style Devices fill:#e1f5ff
    style Collector fill:#fff4e1
    style Storage fill:#f0e1ff
    style Analyzer fill:#e1ffe1
    style WebUI fill:#ffe1e1
```

### Component Responsibilities

| Component | Technology | Primary Responsibilities |
|-----------|-----------|--------------------------|
| **IoT Devices** | Various | Generate and stream entropy samples |
| **Backend Collector** | Node.js + Fastify + TypeScript | Authentication, WebSocket ingestion, API endpoints, statistics computation |
| **PostgreSQL** | PostgreSQL 16+ | Hot data storage (rolling window), long-term statistics, metadata catalog |
| **Storj Network** | Decentralized Storage | Cold archival of 4GB chunks, metadata sidecars, disaster recovery |
| **Analyzer Service** | Python + FastAPI | Statistical tests, analysis job execution, historical re-analysis |
| **Web UI** | React + Vite + TypeScript | User interface, device management, metrics visualization |

---

## Data Flow

### End-to-End Data Pipeline

This sequence diagram illustrates how entropy data flows through the system from collection to visualization:

```mermaid
sequenceDiagram
    participant Dev as Device<br/>(Entropy Source)
    participant WS as WebSocket<br/>Handler
    participant PG as PostgreSQL<br/>(Hot Window)
    participant Spool as Local Spool<br/>(4GB Buffer)
    participant Storj as Storj Network<br/>(Archive)
    participant Stats as Statistics<br/>Service
    participant Anal as Analyzer<br/>Service
    participant UI as Web UI

    Note over Dev,WS: 1. Real-Time Ingestion
    Dev->>WS: Connect with device_token
    WS->>Dev: auth_success + profiles

    loop Every sample interval
        Dev->>WS: entropy_sample(timestamp, bytes)
        WS->>PG: INSERT entropy_samples
        WS->>Spool: Append to current.bin
        WS->>Dev: ack(sample_id)
    end

    Note over Spool,Storj: 2. Archival Process (4GB threshold)
    Spool->>Storj: Upload chunk_XXX.bin
    Spool->>Storj: Upload chunk_XXX.bin.meta.json
    Spool->>PG: INSERT storj_chunks record
    PG->>PG: UPDATE entropy_samples<br/>SET storj_chunk_id

    Note over Stats,Anal: 3. Statistics Computation
    Stats->>PG: Read samples for chunk
    Stats->>Stats: Compute basic stats
    Stats->>PG: INSERT chunk_analysis
    Stats->>PG: INSERT device_timeslice_stats
    Stats->>PG: INSERT coherence_stats (pairs)

    Note over Anal,PG: 4. On-Demand Analysis
    UI->>Anal: Create analysis job<br/>(devices, time_range, tests)
    Anal->>PG: Query entropy_samples<br/>(if in hot window)
    alt Data in Storj
        Anal->>Storj: Download chunk if needed
    end
    Anal->>Anal: Run statistical tests
    Anal->>PG: INSERT analysis_results
    Anal->>UI: Job completed

    Note over UI,PG: 5. Long-Term Metrics Query
    UI->>PG: GET /api/metrics/device/:id<br/>(from, to)
    PG->>UI: Return device_timeslice_stats<br/>(no raw samples needed)

    UI->>PG: GET /api/metrics/coherence<br/>(deviceA, deviceB, from, to)
    PG->>UI: Return coherence_stats<br/>(correlation history)

    Note over PG: 6. Rolling Window Maintenance
    PG->>PG: Check total size > 150GB?
    PG->>PG: DELETE old entropy_samples<br/>(WHERE storj_chunk_id IS NOT NULL<br/>AND timestamp < NOW() - 7 days)
    PG->>PG: VACUUM to reclaim space

    Note right of PG: Long-term stats<br/>are NEVER deleted
```

### Key Data Transformations

1. **Raw Bytes → Database Records**
   - Device sends base64-encoded entropy
   - Backend decodes and stores as `BYTEA` in PostgreSQL
   - Metadata tracked: timestamp, sequence, device_id, profile_id

2. **Hot Samples → Archive Chunks**
   - 4GB spool file accumulated from multiple devices
   - Binary chunk uploaded to Storj
   - Metadata sidecar (`.meta.json`) includes catalog info

3. **Raw Data → Long-Term Statistics**
   - Chunk-level: entropy estimate, uniformity metrics
   - Device timeslices: per-device stats over time buckets
   - Coherence: cross-correlation between device pairs

4. **Statistics → Visualizations**
   - Pre-computed metrics enable fast queries
   - No need to reconstruct from raw data
   - Supports year-over-year comparisons

---

## Data Retention Lifecycle

### Three-Tier Storage Strategy

CoherenceLab implements a sophisticated retention strategy that balances performance, cost, and analytical capability:

```mermaid
flowchart TB
    subgraph Hot["🔥 HOT TIER (~150GB Rolling Window)"]
        direction TB
        HotData["PostgreSQL: entropy_samples<br/>- Raw entropy bytes (BYTEA)<br/>- Timestamps, sequences<br/>- Device & profile references<br/>- Fast queries for recent data"]
        HotRetention["Retention: ~7-30 days<br/>(based on ingestion rate)"]

        HotData -.-> HotRetention
    end

    subgraph Warm["📦 WARM TIER (Long-Term Archive + Stats)"]
        direction TB

        subgraph StorjArchive["Storj Decentralized Storage"]
            RawChunks["4GB Raw Binary Chunks<br/>- chunk_YYYY-MM-DD_uuid.bin<br/>- Immutable, encrypted<br/>- Geographic redundancy"]
            Metadata["Metadata Sidecars<br/>- chunk_XXX.bin.meta.json<br/>- Catalog reconstruction<br/>- Basic statistics"]
        end

        subgraph PgStats["PostgreSQL: Long-Term Stats"]
            ChunkCatalog["storj_chunks<br/>- Chunk metadata<br/>- Time ranges<br/>- Device IDs"]
            ChunkAnalysis["chunk_analysis<br/>- Per-chunk entropy<br/>- Uniformity metrics"]
            DeviceStats["device_timeslice_stats<br/>- Time-bucketed device metrics<br/>- Entropy over time<br/>- Chi-square tests"]
            CoherenceStats["coherence_stats<br/>- Device-pair correlations<br/>- Spatial patterns<br/>- Temporal coherence"]
        end

        WarmRetention["Retention: Indefinite<br/>Statistics: ~KB per chunk<br/>Raw data: Available for re-analysis"]

        RawChunks -.-> WarmRetention
        Metadata -.-> WarmRetention
        ChunkCatalog -.-> WarmRetention
        ChunkAnalysis -.-> WarmRetention
        DeviceStats -.-> WarmRetention
        CoherenceStats -.-> WarmRetention
    end

    subgraph Cold["❄️ COLD TIER (Future: Compressed Aggregates)"]
        direction TB
        Aggregates["Downsampled Statistics<br/>- Hourly/daily buckets<br/>- Multi-device summaries<br/>- Long-term trends"]
        ColdRetention["Retention: Indefinite<br/>Size: Minimal (highly compressed)"]

        Aggregates -.-> ColdRetention
    end

    %% Flow between tiers
    HotData -->|"Spool accumulates 4GB"| RawChunks
    HotData -->|"Metadata extraction"| Metadata
    HotData -->|"Chunk finalized"| ChunkCatalog

    RawChunks -->|"Compute statistics"| ChunkAnalysis
    RawChunks -->|"Per-device analysis"| DeviceStats
    RawChunks -->|"Cross-device analysis"| CoherenceStats

    HotData -->|"Rolling window exceeds 150GB<br/>+ older than MIN_RETENTION_DAYS"| Deletion["❌ Deleted<br/>(only raw samples)"]

    DeviceStats -->|"Future: aggregate"| Aggregates
    CoherenceStats -->|"Future: aggregate"| Aggregates

    %% Re-analysis path
    RawChunks -.->|"Deep re-analysis"| Reanalysis["Analyzer can retrieve<br/>chunks from Storj<br/>for new tests"]
    Reanalysis -.-> ChunkAnalysis
    Reanalysis -.-> DeviceStats
    Reanalysis -.-> CoherenceStats

    style Hot fill:#ffcccc
    style Warm fill:#cce5ff
    style Cold fill:#e6ccff
    style Deletion fill:#ffdddd,stroke:#ff0000
```

### Retention Policy Details

| Tier | Data Type | Retention | Purpose | Size |
|------|-----------|-----------|---------|------|
| **Hot** | `entropy_samples` | Rolling window (7-30 days) | Fast queries, recent analysis | ~150GB |
| **Warm** | Storj chunks (raw) | Indefinite | Deep re-analysis, new tests | Unlimited |
| **Warm** | Storj metadata | Indefinite | Catalog reconstruction | ~1KB per chunk |
| **Warm** | `storj_chunks` | Indefinite | Chunk catalog | ~500 bytes per chunk |
| **Warm** | `chunk_analysis` | Indefinite | Chunk-level stats | ~2KB per chunk |
| **Warm** | `device_timeslice_stats` | Indefinite | Device trends | ~1KB per device per hour |
| **Warm** | `coherence_stats` | Indefinite | Spatial coherence | ~2KB per device-pair per hour |
| **Cold** | Aggregated stats | Indefinite (future) | Long-term trends | Minimal |

### Maintenance Operations

**Hourly Maintenance Job:**
```
1. Check: pg_total_relation_size('entropy_samples') > MAX_DB_SIZE_GB?
2. If YES:
   - Find oldest samples WHERE storj_chunk_id IS NOT NULL
     AND timestamp < NOW() - INTERVAL 'MIN_RETENTION_DAYS days'
   - DELETE in batches (10K rows at a time)
   - Continue until size < MAX_DB_SIZE_GB
3. VACUUM ANALYZE entropy_samples
4. Log operation to maintenance_log
```

**Statistics Computation Trigger:**
```
1. 4GB spool file completed
2. Upload to Storj (chunk + metadata sidecar)
3. Create storj_chunks record
4. Link entropy_samples to chunk
5. Trigger statistics service:
   - Compute chunk_analysis
   - Compute device_timeslice_stats (per device)
   - Compute coherence_stats (all device pairs)
6. Statistics persist forever (not subject to rolling window)
```

---

## Module Responsibilities

### Backend Collector Components

```mermaid
classDiagram
    class WebSocketHandler {
        +authenticateDevice(deviceToken) DeviceAuth
        +handleConnection(socket) void
        +receiveSample(message) void
        +validateSample(sample) boolean
        +storeSample(sample) Promise~string~
        +sendAcknowledgment(sampleId, sequence) void
        -updateDeviceLastSeen(deviceId) void
    }

    class ChunkSpooler {
        +appendBytes(deviceId, bytes) Promise~void~
        +getCurrentSize() number
        +shouldRotate() boolean
        +rotateChunk() Promise~string~
        +uploadPending() Promise~void~
        -createNewSpoolFile() void
    }

    class StorjUploader {
        +uploadChunk(localPath, objectKey) Promise~UploadResult~
        +uploadMetadataSidecar(metadata) Promise~void~
        +downloadChunk(objectKey, destPath) Promise~void~
        +downloadMetadataSidecar(objectKey) Promise~ChunkMetadata~
        +createChunkRecord(params) Promise~string~
        +linkSamplesToChunk(chunkId, timeRange) Promise~number~
    }

    class StatisticsService {
        +computeBasicStats(data) BasicStats
        +createChunkAnalysis(chunkId, data) Promise~void~
        +createDeviceTimesliceStats(params) Promise~void~
        +createCoherenceStats(params) Promise~void~
        +processChunkStatistics(chunkId) Promise~void~
    }

    class MaintenanceScheduler {
        +startScheduler() void
        +runRollingWindowMaintenance() Promise~boolean~
        -getTableSize() Promise~bigint~
        -deleteOldestBatch(beforeTimestamp) Promise~number~
    }

    class MetricsAPI {
        +getDeviceHistory(deviceId, from, to) Promise~TimesliceStats[]~
        +getCoherence(deviceA, deviceB, from, to) Promise~CoherenceStats[]~
        +getChunkAnalysis(from, to) Promise~ChunkInfo[]~
        +getDeviceSummary(deviceId, from, to) Promise~Summary~
        +getGlobalSummary(from, to) Promise~GlobalStats~
    }

    class PostgresClient {
        entropy_samples
        storj_chunks
        chunk_analysis
        device_timeslice_stats
        coherence_stats
        devices
        sampling_profiles
    }

    WebSocketHandler --> PostgresClient : writes to
    WebSocketHandler --> ChunkSpooler : appends raw bytes
    ChunkSpooler --> StorjUploader : triggers upload
    StorjUploader --> PostgresClient : creates records
    StorjUploader --> StatisticsService : triggers analysis
    StatisticsService --> PostgresClient : writes stats
    MaintenanceScheduler --> PostgresClient : prunes data
    MetricsAPI --> PostgresClient : queries stats
```

### Analyzer Service Components

```mermaid
classDiagram
    class AnalysisService {
        +fetchEntropyData(params) Dict~deviceId, bytes~
        +runTest(testName, data, params) TestResult
        +runCrossCorrelation(deviceData, params) List~Result~
        +executeAnalysisJob(jobId) void
        -storeResult(jobId, testName, deviceId, summary, metrics) void
    }

    class StatisticalTests {
        +frequencyTest(data) FrequencyResult
        +entropyTest(data) EntropyResult
        +runsTest(data) RunsResult
        +autocorrelationTest(data, maxLag) AutocorrResult
        +crossCorrelationTest(data1, data2, maxLag) CrossCorrResult
    }

    class JobQueue {
        +createJob(params) AnalysisJob
        +getJob(jobId) AnalysisJob
        +listJobs(status, limit) List~AnalysisJob~
        +updateJobStatus(jobId, status) void
    }

    class StorjRetriever {
        +downloadChunkForAnalysis(chunkId) bytes
        +listChunksInTimeRange(start, end) List~ChunkInfo~
    }

    class DatabaseConnector {
        analysis_jobs
        analysis_results
        entropy_samples
        storj_chunks
        device_timeslice_stats
    }

    AnalysisService --> StatisticalTests : uses
    AnalysisService --> DatabaseConnector : reads/writes
    AnalysisService --> StorjRetriever : fetches archived data
    JobQueue --> DatabaseConnector : manages jobs
    StorjRetriever --> DatabaseConnector : queries metadata

    note for AnalysisService "Can re-analyze historical data\nfrom Storj even after\nrolling window purge"
```

### Frontend Components

```mermaid
classDiagram
    class AuthContext {
        +user User
        +login(email, password) Promise~void~
        +signup(email, password) Promise~void~
        +logout() Promise~void~
        +isAuthenticated boolean
    }

    class DeviceManagement {
        +listDevices() Promise~Device[]~
        +createDevice(params) Promise~Device~
        +updateDevice(id, params) Promise~Device~
        +deleteDevice(id) Promise~void~
        +regenerateToken(id) Promise~string~
    }

    class ProfileManagement {
        +listProfiles(deviceId) Promise~Profile[]~
        +createProfile(deviceId, params) Promise~Profile~
        +updateProfile(id, params) Promise~Profile~
        +deleteProfile(id) Promise~void~
    }

    class AnalysisExplorer {
        +listJobs() Promise~AnalysisJob[]~
        +createJob(params) Promise~AnalysisJob~
        +getJobResults(jobId) Promise~JobWithResults~
        +getAvailableTests() Promise~TestInfo[]~
    }

    class MetricsViewer {
        +getDeviceHistory(deviceId, from, to) Promise~TimesliceStats[]~
        +getCoherence(deviceA, deviceB, from, to) Promise~CoherenceStats[]~
        +getDeviceSummary(deviceId, from, to) Promise~Summary~
        +renderEntropyChart(stats) Component
        +renderCoherenceHeatmap(stats) Component
    }

    class APIClient {
        +fetch(endpoint, options) Promise~Response~
        auth
        devices
        profiles
        analysis
        metrics
    }

    AuthContext --> APIClient : uses
    DeviceManagement --> APIClient : uses
    ProfileManagement --> APIClient : uses
    AnalysisExplorer --> APIClient : uses
    MetricsViewer --> APIClient : uses
```

---

## Database Schema

### Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ Device : owns
    User ||--o{ AnalysisJob : creates

    Device ||--o{ SamplingProfile : has
    Device ||--o{ EntropySample : generates

    SamplingProfile ||--o{ EntropySample : configures

    StorjChunk ||--o{ EntropySample : archives
    StorjChunk ||--o{ ChunkAnalysis : analyzed_by

    AnalysisJob ||--o{ AnalysisResult : produces

    User {
        uuid id PK
        string email UK
        string password_hash
        enum role
        timestamp created_at
    }

    Device {
        uuid id PK
        uuid user_id FK
        string name
        string description
        enum client_type
        string device_token UK
        enum status
        timestamp last_seen_at
    }

    SamplingProfile {
        uuid id PK
        uuid device_id FK
        string label
        decimal sample_rate_hz
        int sample_size_bytes
        json metadata
        boolean is_active
    }

    EntropySample {
        uuid id PK
        uuid device_id FK
        uuid profile_id FK
        timestamp timestamp
        bigint sequence
        int byte_length
        bytea sample_data
        uuid storj_chunk_id FK
    }

    StorjChunk {
        uuid id PK
        string bucket
        string object_key
        bigint size_bytes
        bigint byte_count
        int sample_count
        timestamp min_timestamp
        timestamp max_timestamp
        uuid[] device_ids
        timestamp uploaded_at
        enum status
    }

    ChunkAnalysis {
        uuid id PK
        uuid chunk_id FK
        json tests
        json metrics
        timestamp created_at
    }

    DeviceTimesliceStats {
        uuid id PK
        uuid device_id
        timestamp bucket_start
        timestamp bucket_end
        bigint sample_count
        bigint byte_count
        float entropy_estimate
        json uniformity_chi_square
        json runs_test
        json autocorrelation
        json extra
    }

    CoherenceStats {
        uuid id PK
        timestamp bucket_start
        timestamp bucket_end
        uuid device_a_id
        uuid device_b_id
        json correlation_metrics
        json tests
    }

    AnalysisJob {
        uuid id PK
        uuid user_id FK
        uuid[] device_ids
        timestamp time_range_start
        timestamp time_range_end
        string[] test_names
        json parameters
        enum status
        string error_message
        timestamp completed_at
    }

    AnalysisResult {
        uuid id PK
        uuid job_id FK
        string test_name
        uuid device_id
        json summary
        json metrics
    }
```

### Long-Term Statistics Tables (Never Purged)

These tables persist indefinitely and are **NOT** subject to the rolling window:

| Table | Purpose | Typical Row Size | Expected Growth |
|-------|---------|------------------|-----------------|
| `chunk_analysis` | Per-chunk statistical summary | ~2-5 KB | 1 row per 4GB chunk |
| `device_timeslice_stats` | Device metrics per time bucket | ~1-3 KB | 1 row per device per hour |
| `coherence_stats` | Device-pair correlation | ~2-4 KB | N*(N-1)/2 rows per hour (N=devices) |
| `storj_chunks` | Chunk catalog | ~500 bytes | 1 row per 4GB chunk |

**Example Growth Calculation:**
- 10 devices, 1 sample/sec, 1KB per sample
- Daily data: 10 * 86,400 * 1,024 = ~863 MB/day
- 4GB chunk every ~4.6 days
- Timeslice stats: 10 devices * 24 hours * 1KB = 240 KB/day
- Coherence stats: 45 pairs * 24 hours * 2KB = 2.16 MB/day
- **Total long-term stats: ~2.4 MB/day** vs. 863 MB/day raw data

---

## API Endpoints Summary

### Backend Collector (Port 3000)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/auth/signup` | POST | Create new user account |
| `/api/auth/login` | POST | Authenticate user |
| `/api/auth/logout` | POST | End user session |
| `/api/auth/me` | GET | Get current user info |
| `/api/devices` | GET | List user's devices |
| `/api/devices` | POST | Create new device |
| `/api/devices/:id` | GET | Get device details |
| `/api/devices/:id` | PATCH | Update device |
| `/api/devices/:id` | DELETE | Delete device |
| `/api/devices/:id/regenerate-token` | POST | Regenerate device token |
| `/api/devices/:id/profiles` | GET | List device profiles |
| `/api/devices/:id/profiles` | POST | Create profile |
| `/api/profiles/:id` | GET | Get profile details |
| `/api/profiles/:id` | PATCH | Update profile |
| `/api/profiles/:id` | DELETE | Delete profile |
| `/api/metrics/device/:id` | GET | Get device timeslice stats |
| `/api/metrics/coherence` | GET | Get cross-device correlation |
| `/api/metrics/chunks` | GET | Get chunk analysis results |
| `/api/metrics/device/:id/summary` | GET | Get aggregated device stats |
| `/api/metrics/global/summary` | GET | Get system-wide metrics |
| `/ws/entropy` | WebSocket | Stream entropy samples |
| `/healthz` | GET | Health check |
| `/readyz` | GET | Readiness check |

### Analyzer Service (Port 8000)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/analysis/tests` | GET | List available tests |
| `/analysis/jobs` | POST | Create analysis job |
| `/analysis/jobs/:id` | GET | Get job status and results |
| `/analysis/jobs` | GET | List recent jobs |
| `/health` | GET | Health check |

---

## Performance Considerations

### Query Optimization

**Hot Data Queries (Recent Analysis):**
- Index: `(device_id, timestamp)`
- Index: `(storj_chunk_id)`
- Partitioned by timestamp for fast range queries
- Typical query time: <100ms for 1 day of data

**Long-Term Statistics Queries:**
- Index: `(device_id, bucket_start)`
- Index: `(device_a_id, device_b_id, bucket_start)`
- Pre-computed metrics eliminate raw data scans
- Typical query time: <50ms for 1 year of timeslices

**Archival Retrieval (Re-analysis):**
- Storj download time: ~30-60 seconds for 4GB chunk
- Parallel downloads possible for multiple chunks
- Metadata sidecars retrieved in <1 second

### Scalability Targets

| Metric | MVP Target | Scale Target |
|--------|-----------|--------------|
| Concurrent devices | 10-50 | 1,000+ |
| Samples per second (total) | 10-100 | 10,000+ |
| Database size (hot) | 150 GB | 500 GB |
| Storj archive size | Unlimited | Petabytes |
| Long-term stats size | <1 GB | <100 GB |
| Metrics query response | <100ms | <100ms |
| Analysis job latency | <1 minute | <5 minutes |

---

## Disaster Recovery

### Catalog Reconstruction from Storj

In case of database loss, the catalog can be reconstructed from Storj metadata sidecars:

```bash
# 1. List all .meta.json files in Storj bucket
uplink ls --recursive sj://coherencelab-entropy/coherencelab/chunks/

# 2. Download all metadata sidecars
uplink cp --recursive \
  sj://coherencelab-entropy/coherencelab/chunks/**/*.meta.json \
  ./metadata-recovery/

# 3. Parse metadata and rebuild database
node scripts/rebuild-catalog-from-metadata.js ./metadata-recovery/
```

Each `.meta.json` file contains:
```json
{
  "chunkId": "uuid",
  "bucket": "coherencelab-entropy",
  "objectKey": "coherencelab/chunks/2025/01/15/chunk_abc.bin",
  "sizeBytes": 4294967296,
  "byteCount": 4200000000,
  "sampleCount": 42000,
  "minTimestamp": "2025-01-15T00:00:00Z",
  "maxTimestamp": "2025-01-15T23:59:59Z",
  "deviceIds": ["device-1", "device-2"],
  "uploadedAt": "2025-01-16T00:30:00Z",
  "version": "1.0",
  "basicStats": {
    "entropyEstimate": 0.9998,
    "onesFraction": 0.5001
  }
}
```

This self-documenting approach ensures data is never lost even if the database is completely destroyed.

---

## Future Enhancements

### Planned Features

1. **Real-Time Dashboards**
   - WebSocket updates for live entropy visualization
   - Anomaly detection alerts

2. **Geographic Coherence**
   - Device location tracking
   - Spatial heatmaps
   - Distance-based correlation analysis

3. **Advanced Analytics**
   - Machine learning on coherence patterns
   - Predictive modeling
   - Spectral analysis

4. **Enhanced Archival**
   - Compression for older chunks
   - Deduplication across device streams
   - Automated cold tier aggregation

5. **Multi-Tenancy**
   - Organization-level isolation
   - Shared device pools
   - Federated deployments

---

## References

- [NIST SP 800-22: Statistical Test Suite for Random Number Generators](https://csrc.nist.gov/publications/detail/sp/800-22/rev-1a/final)
- [Storj Network Documentation](https://docs.storj.io/)
- [Prisma ORM Documentation](https://www.prisma.io/docs)
- [Fastify Framework](https://www.fastify.io/)
- [FastAPI Framework](https://fastapi.tiangolo.com/)
