-- CoherenceLab Supabase Schema Migration
-- This creates all tables needed for the entropy collection platform

-- ============================================================================
-- ENUMS
-- ============================================================================
CREATE TYPE user_role AS ENUM ('user', 'admin');
CREATE TYPE device_client_type AS ENUM ('raspi', 'android', 'ios', 'linux', 'unknown');
CREATE TYPE device_status AS ENUM ('active', 'inactive', 'error');
CREATE TYPE analysis_job_status AS ENUM ('queued', 'running', 'completed', 'failed');
CREATE TYPE storage_chunk_status AS ENUM ('pending', 'uploading', 'uploaded', 'failed');

-- ============================================================================
-- PROFILES TABLE (replaces users table)
-- Links to Supabase auth.users
-- ============================================================================
CREATE TABLE profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    role user_role DEFAULT 'user' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, email, role)
    VALUES (NEW.id, NEW.email, 'user');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER profiles_updated_at
    BEFORE UPDATE ON profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================================
-- DEVICES TABLE
-- ============================================================================
CREATE TABLE devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    client_type device_client_type DEFAULT 'unknown' NOT NULL,
    device_token TEXT UNIQUE NOT NULL,
    status device_status DEFAULT 'active' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    last_seen_at TIMESTAMPTZ
);

CREATE INDEX idx_devices_user_id ON devices(user_id);
CREATE INDEX idx_devices_token ON devices(device_token);

-- ============================================================================
-- SAMPLING PROFILES TABLE
-- ============================================================================
CREATE TABLE sampling_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    sample_rate_hz DECIMAL(10, 6) NOT NULL,
    sample_size_bytes INTEGER NOT NULL,
    metadata JSONB DEFAULT '{}' NOT NULL,
    is_active BOOLEAN DEFAULT TRUE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_sampling_profiles_device_id ON sampling_profiles(device_id);

CREATE TRIGGER sampling_profiles_updated_at
    BEFORE UPDATE ON sampling_profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================================
-- STORAGE CHUNKS TABLE (Supabase Storage for MVP, future Storj upgrade)
-- ============================================================================
CREATE TABLE storage_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    storage_provider TEXT NOT NULL DEFAULT 'supabase',
    bucket TEXT NOT NULL,
    object_key TEXT NOT NULL,
    size_bytes BIGINT NOT NULL,
    byte_count BIGINT NOT NULL,
    sample_count INTEGER NOT NULL,
    min_timestamp TIMESTAMPTZ NOT NULL,
    max_timestamp TIMESTAMPTZ NOT NULL,
    device_ids TEXT[] NOT NULL,
    uploaded_at TIMESTAMPTZ,
    status storage_chunk_status DEFAULT 'pending' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_storage_chunks_status ON storage_chunks(status);
CREATE INDEX idx_storage_chunks_timestamps ON storage_chunks(min_timestamp, max_timestamp);

-- ============================================================================
-- ENTROPY SAMPLES TABLE
-- ============================================================================
CREATE TABLE entropy_samples (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    profile_id UUID NOT NULL REFERENCES sampling_profiles(id) ON DELETE CASCADE,
    timestamp TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    sequence BIGINT NOT NULL,
    byte_length INTEGER NOT NULL,
    sample_data BYTEA NOT NULL,
    storage_chunk_id UUID REFERENCES storage_chunks(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_entropy_samples_device_timestamp ON entropy_samples(device_id, timestamp);
CREATE INDEX idx_entropy_samples_storage_chunk ON entropy_samples(storage_chunk_id);
CREATE INDEX idx_entropy_samples_timestamp ON entropy_samples(timestamp);

-- ============================================================================
-- ANALYSIS JOBS TABLE
-- ============================================================================
CREATE TABLE analysis_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    device_ids TEXT[],
    time_range_start TIMESTAMPTZ NOT NULL,
    time_range_end TIMESTAMPTZ NOT NULL,
    test_names TEXT[] NOT NULL,
    parameters JSONB DEFAULT '{}' NOT NULL,
    status analysis_job_status DEFAULT 'queued' NOT NULL,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ
);

CREATE INDEX idx_analysis_jobs_user_id ON analysis_jobs(user_id);
CREATE INDEX idx_analysis_jobs_status ON analysis_jobs(status);
CREATE INDEX idx_analysis_jobs_created_at ON analysis_jobs(created_at);

-- ============================================================================
-- ANALYSIS RESULTS TABLE
-- ============================================================================
CREATE TABLE analysis_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id UUID NOT NULL REFERENCES analysis_jobs(id) ON DELETE CASCADE,
    test_name TEXT NOT NULL,
    device_id TEXT,
    summary JSONB NOT NULL,
    metrics JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_analysis_results_job_id ON analysis_results(job_id);
CREATE INDEX idx_analysis_results_test_name ON analysis_results(test_name);

-- ============================================================================
-- MAINTENANCE LOG TABLE
-- ============================================================================
CREATE TABLE maintenance_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    operation_type TEXT NOT NULL,
    target_table TEXT NOT NULL,
    details JSONB DEFAULT '{}' NOT NULL,
    rows_affected BIGINT,
    bytes_freed BIGINT,
    executed_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    duration_ms INTEGER
);

CREATE INDEX idx_maintenance_log_executed_at ON maintenance_log(executed_at);

-- ============================================================================
-- LONG-TERM STATISTICS TABLES
-- These tables are NOT subject to the rolling window and persist indefinitely
-- ============================================================================

-- Chunk-level analysis results
CREATE TABLE chunk_analysis (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chunk_id UUID NOT NULL REFERENCES storage_chunks(id) ON DELETE CASCADE,
    tests JSONB NOT NULL,
    metrics JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_chunk_analysis_chunk_id ON chunk_analysis(chunk_id);
CREATE INDEX idx_chunk_analysis_created_at ON chunk_analysis(created_at);

-- Device-level statistics bucketed by time
CREATE TABLE device_timeslice_stats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id UUID NOT NULL,
    bucket_start TIMESTAMPTZ NOT NULL,
    bucket_end TIMESTAMPTZ NOT NULL,
    sample_count BIGINT NOT NULL,
    byte_count BIGINT NOT NULL,
    entropy_estimate DOUBLE PRECISION,
    uniformity_chi_square JSONB,
    runs_test JSONB,
    autocorrelation JSONB,
    extra JSONB DEFAULT '{}' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_device_timeslice_stats_device_bucket ON device_timeslice_stats(device_id, bucket_start);
CREATE INDEX idx_device_timeslice_stats_bucket ON device_timeslice_stats(bucket_start, bucket_end);
CREATE INDEX idx_device_timeslice_stats_created_at ON device_timeslice_stats(created_at);

-- Cross-device coherence statistics
CREATE TABLE coherence_stats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_start TIMESTAMPTZ NOT NULL,
    bucket_end TIMESTAMPTZ NOT NULL,
    device_a_id UUID NOT NULL,
    device_b_id UUID NOT NULL,
    correlation_metrics JSONB NOT NULL,
    tests JSONB DEFAULT '{}' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_coherence_stats_devices_bucket ON coherence_stats(device_a_id, device_b_id, bucket_start);
CREATE INDEX idx_coherence_stats_bucket ON coherence_stats(bucket_start, bucket_end);
CREATE INDEX idx_coherence_stats_created_at ON coherence_stats(created_at);

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Generate a secure device token (64 hex characters = 32 bytes)
CREATE OR REPLACE FUNCTION generate_device_token()
RETURNS TEXT AS $$
BEGIN
    RETURN encode(gen_random_bytes(32), 'hex');
END;
$$ LANGUAGE plpgsql;

-- Get count of devices for a user (for limit enforcement)
CREATE OR REPLACE FUNCTION get_user_device_count(user_uuid UUID)
RETURNS INTEGER AS $$
BEGIN
    RETURN (SELECT COUNT(*) FROM devices WHERE user_id = user_uuid);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
