import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export default function DeviceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [showToken, setShowToken] = useState(false);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['devices', id],
    queryFn: () => api.devices.get(id!),
  });

  const regenerateTokenMutation = useMutation({
    mutationFn: () => api.devices.regenerateToken(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['devices', id] });
    },
  });

  if (isLoading) {
    return <div className="text-center py-12 text-gray-500">Loading device...</div>;
  }

  if (!data) {
    return <div className="text-center py-12 text-gray-500">Device not found</div>;
  }

  const device = data.device;

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-4">
        <Link to="/devices" className="text-primary-600 hover:text-primary-700">
          ← Back to Devices
        </Link>
      </div>

      <div className="card">
        <div className="flex items-start justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">{device.name}</h1>
            <p className="text-gray-600 mt-1">{device.description || 'No description'}</p>
          </div>
          <span
            className={`badge text-base ${
              device.status === 'active'
                ? 'badge-success'
                : device.status === 'error'
                ? 'badge-error'
                : 'badge-warning'
            }`}
          >
            {device.status}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-6 mb-6">
          <div>
            <div className="text-sm text-gray-500 mb-1">Device ID</div>
            <div className="font-mono text-sm">{device.id}</div>
          </div>
          <div>
            <div className="text-sm text-gray-500 mb-1">Client Type</div>
            <div className="font-medium">{device.clientType}</div>
          </div>
          <div>
            <div className="text-sm text-gray-500 mb-1">Created</div>
            <div className="font-medium">{new Date(device.createdAt).toLocaleString()}</div>
          </div>
          <div>
            <div className="text-sm text-gray-500 mb-1">Last Seen</div>
            <div className="font-medium">
              {device.lastSeenAt ? new Date(device.lastSeenAt).toLocaleString() : 'Never'}
            </div>
          </div>
        </div>

        <div className="border-t pt-6">
          <h3 className="text-lg font-semibold mb-4">Device Token</h3>
          <p className="text-sm text-gray-600 mb-4">
            Use this token to authenticate your device when connecting to the entropy collector.
          </p>

          <div className="bg-gray-50 p-4 rounded-md">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">Token:</span>
              <button
                onClick={() => setShowToken(!showToken)}
                className="text-sm text-primary-600 hover:text-primary-700"
              >
                {showToken ? 'Hide' : 'Show'}
              </button>
            </div>
            <div className="font-mono text-sm bg-white p-3 rounded border">
              {showToken ? device.deviceToken : '••••••••••••••••••••••••••••••••'}
            </div>
          </div>

          <button
            onClick={() => {
              if (confirm('Are you sure? This will invalidate the current token.')) {
                regenerateTokenMutation.mutate();
              }
            }}
            className="mt-4 btn-secondary text-sm"
            disabled={regenerateTokenMutation.isPending}
          >
            Regenerate Token
          </button>
        </div>
      </div>

      <div className="card">
        <h2 className="text-xl font-semibold mb-4">Sampling Profiles</h2>
        {device.samplingProfiles && device.samplingProfiles.length > 0 ? (
          <div className="space-y-3">
            {device.samplingProfiles.map((profile: any) => (
              <div key={profile.id} className="border rounded-lg p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-medium text-gray-900">{profile.label}</h4>
                    <div className="mt-2 text-sm space-y-1">
                      <div>
                        <span className="text-gray-500">Rate:</span>{' '}
                        <span className="font-medium">{profile.sampleRateHz} Hz</span>
                      </div>
                      <div>
                        <span className="text-gray-500">Size:</span>{' '}
                        <span className="font-medium">{profile.sampleSizeBytes} bytes</span>
                      </div>
                    </div>
                  </div>
                  <span className={`badge ${profile.isActive ? 'badge-success' : 'badge-warning'}`}>
                    {profile.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500">No sampling profiles configured</p>
        )}
      </div>

      <div className="card">
        <h2 className="text-xl font-semibold mb-4">Connection Example</h2>
        <p className="text-sm text-gray-600 mb-4">
          Example WebSocket connection from your device:
        </p>
        <pre className="bg-gray-50 p-4 rounded-md overflow-x-auto text-sm">
          <code>{`const ws = new WebSocket(\n  'ws://your-server/ws/entropy?token=${showToken ? device.deviceToken : 'YOUR_DEVICE_TOKEN'}'\n);\n\nws.onopen = () => {\n  // Send entropy samples\n  ws.send(JSON.stringify({\n    timestamp: new Date().toISOString(),\n    sequence: 1,\n    profileId: 'YOUR_PROFILE_ID',\n    bytes: btoa(entropyData) // base64 encoded\n  }));\n};`}</code>
        </pre>
      </div>
    </div>
  );
}
