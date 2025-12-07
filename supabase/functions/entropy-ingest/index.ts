/**
 * Supabase Edge Function: Entropy Ingest
 *
 * Handles entropy sample ingestion from devices.
 * Devices authenticate via device_token header.
 *
 * POST /functions/v1/entropy-ingest
 * Headers:
 *   x-device-token: <device_token>
 * Body:
 *   {
 *     samples: [{
 *       profile_id: string,
 *       timestamp: string (ISO 8601),
 *       sequence: number,
 *       byte_length: number,
 *       sample_data: string (base64 encoded)
 *     }]
 *   }
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

// CORS headers for preflight requests
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-device-token',
};

interface EntropySample {
  profile_id: string;
  timestamp: string;
  sequence: number;
  byte_length: number;
  sample_data: string; // base64 encoded
}

interface IngestRequest {
  samples: EntropySample[];
}

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Only allow POST
    if (req.method !== 'POST') {
      return new Response(
        JSON.stringify({ error: 'Method not allowed' }),
        { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get device token from header
    const deviceToken = req.headers.get('x-device-token');
    if (!deviceToken) {
      return new Response(
        JSON.stringify({ error: 'Missing x-device-token header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Initialize Supabase client with service role key
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Validate device token and get device info
    const { data: device, error: deviceError } = await supabase
      .from('devices')
      .select('id, user_id, status')
      .eq('device_token', deviceToken)
      .single();

    if (deviceError || !device) {
      return new Response(
        JSON.stringify({ error: 'Invalid device token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (device.status === 'inactive') {
      return new Response(
        JSON.stringify({ error: 'Device is inactive' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Parse request body
    const body: IngestRequest = await req.json();

    if (!body.samples || !Array.isArray(body.samples) || body.samples.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Invalid request: samples array required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate each sample has a valid profile_id for this device
    const profileIds = [...new Set(body.samples.map(s => s.profile_id))];
    const { data: profiles, error: profileError } = await supabase
      .from('sampling_profiles')
      .select('id')
      .eq('device_id', device.id)
      .in('id', profileIds);

    if (profileError) {
      return new Response(
        JSON.stringify({ error: 'Failed to validate profiles' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const validProfileIds = new Set(profiles?.map(p => p.id) ?? []);
    const invalidProfiles = profileIds.filter(id => !validProfileIds.has(id));

    if (invalidProfiles.length > 0) {
      return new Response(
        JSON.stringify({ error: `Invalid profile IDs: ${invalidProfiles.join(', ')}` }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Insert samples
    const samplesToInsert = body.samples.map(sample => ({
      device_id: device.id,
      profile_id: sample.profile_id,
      timestamp: sample.timestamp,
      sequence: sample.sequence,
      byte_length: sample.byte_length,
      sample_data: Uint8Array.from(atob(sample.sample_data), c => c.charCodeAt(0)),
    }));

    const { error: insertError } = await supabase
      .from('entropy_samples')
      .insert(samplesToInsert);

    if (insertError) {
      console.error('Insert error:', insertError);
      return new Response(
        JSON.stringify({ error: 'Failed to insert samples' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Update device last_seen_at
    await supabase
      .from('devices')
      .update({
        last_seen_at: new Date().toISOString(),
        status: 'active'
      })
      .eq('id', device.id);

    return new Response(
      JSON.stringify({
        success: true,
        inserted: body.samples.length,
        device_id: device.id,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );

  } catch (error) {
    console.error('Error processing request:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
