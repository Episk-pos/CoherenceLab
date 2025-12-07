-- CoherenceLab Storage Buckets
-- Creates the Supabase Storage buckets for entropy data

-- Create entropy-chunks bucket for large binary data
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'entropy-chunks',
    'entropy-chunks',
    false,
    52428800, -- 50MB
    ARRAY['application/octet-stream']
)
ON CONFLICT (id) DO NOTHING;

-- RLS policies for entropy-chunks bucket
-- Only service role can upload (devices use Edge Function)
CREATE POLICY "Service role can manage entropy chunks"
ON storage.objects
FOR ALL
USING (bucket_id = 'entropy-chunks' AND auth.role() = 'service_role')
WITH CHECK (bucket_id = 'entropy-chunks' AND auth.role() = 'service_role');

-- Authenticated users can read their own device chunks
-- (The path includes device_id which is owned by user)
CREATE POLICY "Users can read own device chunks"
ON storage.objects
FOR SELECT
USING (
    bucket_id = 'entropy-chunks'
    AND auth.role() = 'authenticated'
    AND EXISTS (
        SELECT 1 FROM devices d
        WHERE d.user_id = auth.uid()
        AND storage.objects.name LIKE d.id::text || '/%'
    )
);
