import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '@/lib/api';
import { Device } from '@coherencelab/shared';

interface DevicesResponse {
  devices: (Device & { _count: { entropySamples: number } })[];
}

export default function DashboardPage() {
  const { data, isLoading } = useQuery<DevicesResponse>({
    queryKey: ['devices'],
    queryFn: () => api.devices.list(),
  });

  const devices = data?.devices || [];
  const activeDevices = devices.filter(d => d.status === 'active').length;
  const totalSamples = devices.reduce((sum, d) => sum + d._count.entropySamples, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-2 text-gray-600">
          Welcome to CoherenceLab - Distributed Entropy Research Platform
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="card">
          <div className="text-sm font-medium text-gray-500">Total Devices</div>
          <div className="mt-2 text-3xl font-bold text-gray-900">{devices.length}</div>
        </div>

        <div className="card">
          <div className="text-sm font-medium text-gray-500">Active Devices</div>
          <div className="mt-2 text-3xl font-bold text-green-600">{activeDevices}</div>
        </div>

        <div className="card">
          <div className="text-sm font-medium text-gray-500">Total Samples</div>
          <div className="mt-2 text-3xl font-bold text-primary-600">
            {totalSamples.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Recent Devices */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-900">Recent Devices</h2>
          <Link to="/devices" className="text-sm text-primary-600 hover:text-primary-700">
            View all →
          </Link>
        </div>

        {isLoading ? (
          <div className="text-center py-8 text-gray-500">Loading devices...</div>
        ) : devices.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-gray-500 mb-4">No devices yet</p>
            <Link to="/devices" className="btn-primary">
              Add your first device
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead>
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Samples
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Last Seen
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {devices.slice(0, 5).map((device) => (
                  <tr key={device.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <Link
                        to={`/devices/${device.id}`}
                        className="text-sm font-medium text-primary-600 hover:text-primary-700"
                      >
                        {device.name}
                      </Link>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {device.clientType}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`badge ${
                          device.status === 'active'
                            ? 'badge-success'
                            : device.status === 'error'
                            ? 'badge-error'
                            : 'badge-warning'
                        }`}
                      >
                        {device.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {device._count.entropySamples.toLocaleString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {device.lastSeenAt
                        ? new Date(device.lastSeenAt).toLocaleString()
                        : 'Never'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">Add Device</h3>
          <p className="text-gray-600 mb-4 text-sm">
            Register a new device to start collecting entropy samples
          </p>
          <Link to="/devices" className="btn-primary">
            Manage Devices
          </Link>
        </div>

        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">Run Analysis</h3>
          <p className="text-gray-600 mb-4 text-sm">
            Analyze collected data for randomness and coherence patterns
          </p>
          <Link to="/analysis" className="btn-primary">
            View Analysis
          </Link>
        </div>
      </div>
    </div>
  );
}
