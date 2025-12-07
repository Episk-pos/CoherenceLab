-- CoherenceLab Row Level Security Policies
-- Ensures users can only access their own data

-- ============================================================================
-- ENABLE RLS ON ALL USER-OWNED TABLES
-- ============================================================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE sampling_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE entropy_samples ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_results ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- PROFILES POLICIES
-- ============================================================================
CREATE POLICY "Users can view own profile"
    ON profiles FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
    ON profiles FOR UPDATE
    USING (auth.uid() = id);

-- ============================================================================
-- DEVICES POLICIES
-- ============================================================================
CREATE POLICY "Users can view own devices"
    ON devices FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own devices"
    ON devices FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own devices"
    ON devices FOR UPDATE
    USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own devices"
    ON devices FOR DELETE
    USING (auth.uid() = user_id);

-- ============================================================================
-- SAMPLING PROFILES POLICIES
-- ============================================================================
CREATE POLICY "Users can view own sampling profiles"
    ON sampling_profiles FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM devices
            WHERE devices.id = sampling_profiles.device_id
            AND devices.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can insert sampling profiles for own devices"
    ON sampling_profiles FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM devices
            WHERE devices.id = device_id
            AND devices.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can update own sampling profiles"
    ON sampling_profiles FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM devices
            WHERE devices.id = sampling_profiles.device_id
            AND devices.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can delete own sampling profiles"
    ON sampling_profiles FOR DELETE
    USING (
        EXISTS (
            SELECT 1 FROM devices
            WHERE devices.id = sampling_profiles.device_id
            AND devices.user_id = auth.uid()
        )
    );

-- ============================================================================
-- ENTROPY SAMPLES POLICIES
-- Read-only for users via web app
-- Insertion happens via Edge Function with service role
-- ============================================================================
CREATE POLICY "Users can view own entropy samples"
    ON entropy_samples FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM devices
            WHERE devices.id = entropy_samples.device_id
            AND devices.user_id = auth.uid()
        )
    );

-- ============================================================================
-- ANALYSIS JOBS POLICIES
-- ============================================================================
CREATE POLICY "Users can view own analysis jobs"
    ON analysis_jobs FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can create own analysis jobs"
    ON analysis_jobs FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- ANALYSIS RESULTS POLICIES
-- ============================================================================
CREATE POLICY "Users can view results for own jobs"
    ON analysis_results FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM analysis_jobs
            WHERE analysis_jobs.id = analysis_results.job_id
            AND analysis_jobs.user_id = auth.uid()
        )
    );

-- ============================================================================
-- STORAGE BUCKET AND POLICIES
-- ============================================================================

-- Create bucket for entropy chunk storage (run separately if using dashboard)
-- INSERT INTO storage.buckets (id, name, public)
-- VALUES ('entropy-chunks', 'entropy-chunks', false);

-- Storage object policies
CREATE POLICY "Users can read own entropy chunks"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'entropy-chunks' AND
        EXISTS (
            SELECT 1 FROM storage_chunks sc
            JOIN devices d ON d.id = ANY(string_to_array(array_to_string(sc.device_ids, ','), ',')::uuid[])
            WHERE sc.object_key = name
            AND d.user_id = auth.uid()
        )
    );

-- Service role handles uploads, so no INSERT policy needed for regular users
