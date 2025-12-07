import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, DeviceWithCount } from '@/lib/api';
import type { DeviceClientType } from '@/lib/database.types';

export default function DevicesPage() {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const queryClient = useQueryClient();

  const { data: devices = [], isLoading } = useQuery<DeviceWithCount[]>({
    queryKey: ['devices'],
    queryFn: () => api.devices.list(),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.devices.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['devices'] });
    },
  });

  const handleDelete = async (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete device "${name}"?`)) {
      await deleteMutation.mutateAsync(id);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Devices</h1>
          <p className="mt-2 text-gray-600">
            Manage your entropy collection devices
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="btn-primary"
        >
          Add Device
        </button>
      </div>

      {isLoading ? (
        <div className="card text-center py-12 text-gray-500">Loading devices...</div>
      ) : devices.length === 0 ? (
        <div className="card text-center py-12">
          <h3 className="text-lg font-medium text-gray-900 mb-2">No devices yet</h3>
          <p className="text-gray-600 mb-6">
            Get started by adding your first entropy collection device
          </p>
          <button onClick={() => setShowCreateModal(true)} className="btn-primary">
            Add Device
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {devices.map((device) => (
            <div key={device.id} className="card">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">{device.name}</h3>
                  <p className="text-sm text-gray-500 mt-1">{device.client_type}</p>
                </div>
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
              </div>

              {device.description && (
                <p className="text-sm text-gray-600 mb-4">{device.description}</p>
              )}

              <div className="space-y-2 mb-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">Profiles:</span>
                  <span className="font-medium">
                    {(device.sampling_profiles?.[0]?.count ?? 0).toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Last seen:</span>
                  <span className="font-medium">
                    {device.last_seen_at
                      ? new Date(device.last_seen_at).toLocaleDateString()
                      : 'Never'}
                  </span>
                </div>
              </div>

              <div className="flex space-x-2">
                <Link
                  to={`/devices/${device.id}`}
                  className="flex-1 text-center btn-primary text-sm"
                >
                  Details
                </Link>
                <button
                  onClick={() => handleDelete(device.id, device.name)}
                  className="btn-danger text-sm"
                  disabled={deleteMutation.isPending}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreateModal && (
        <CreateDeviceModal onClose={() => setShowCreateModal(false)} />
      )}
    </div>
  );
}

function CreateDeviceModal({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [clientType, setClientType] = useState<DeviceClientType>('linux');
  const queryClient = useQueryClient();

  const createMutation = useMutation({
    mutationFn: (data: { name: string; description?: string; clientType?: DeviceClientType }) =>
      api.devices.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['devices'] });
      onClose();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate({ name, description: description || undefined, clientType });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-md w-full p-6">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">Add Device</h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Device Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input"
              placeholder="My Raspberry Pi"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="input"
              rows={3}
              placeholder="Optional description..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Client Type
            </label>
            <select
              value={clientType}
              onChange={(e) => setClientType(e.target.value as DeviceClientType)}
              className="input"
            >
              <option value="raspi">Raspberry Pi</option>
              <option value="linux">Linux</option>
              <option value="android">Android</option>
              <option value="ios">iOS</option>
              <option value="unknown">Unknown</option>
            </select>
          </div>

          {createMutation.error && (
            <div className="text-red-600 text-sm">
              {createMutation.error instanceof Error ? createMutation.error.message : 'Failed to create device'}
            </div>
          )}

          <div className="flex space-x-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="flex-1 btn-primary"
            >
              {createMutation.isPending ? 'Creating...' : 'Create Device'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
