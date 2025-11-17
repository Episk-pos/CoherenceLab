/**
 * API client for CoherenceLab backend
 */

const API_BASE = '/api';

class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

async function fetchApi<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    credentials: 'include', // Include cookies
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new ApiError(response.status, error.error || response.statusText);
  }

  return response.json();
}

export const api = {
  // Auth
  auth: {
    signup: (email: string, password: string) =>
      fetchApi('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),

    login: (email: string, password: string) =>
      fetchApi('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),

    logout: () =>
      fetchApi('/auth/logout', {
        method: 'POST',
      }),

    me: () => fetchApi('/auth/me'),
  },

  // Devices
  devices: {
    list: () => fetchApi('/devices'),

    get: (id: string) => fetchApi(`/devices/${id}`),

    create: (data: {
      name: string;
      description?: string;
      clientType?: string;
    }) =>
      fetchApi('/devices', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    update: (id: string, data: Partial<{ name: string; description: string; status: string }>) =>
      fetchApi(`/devices/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),

    delete: (id: string) =>
      fetchApi(`/devices/${id}`, {
        method: 'DELETE',
      }),

    regenerateToken: (id: string) =>
      fetchApi(`/devices/${id}/regenerate-token`, {
        method: 'POST',
      }),
  },

  // Profiles
  profiles: {
    list: (deviceId: string) => fetchApi(`/devices/${deviceId}/profiles`),

    get: (id: string) => fetchApi(`/profiles/${id}`),

    create: (deviceId: string, data: {
      label: string;
      sampleRateHz: number;
      sampleSizeBytes: number;
      metadata?: Record<string, any>;
      isActive?: boolean;
    }) =>
      fetchApi(`/devices/${deviceId}/profiles`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    update: (id: string, data: Partial<{
      label: string;
      sampleRateHz: number;
      sampleSizeBytes: number;
      metadata: Record<string, any>;
      isActive: boolean;
    }>) =>
      fetchApi(`/profiles/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),

    delete: (id: string) =>
      fetchApi(`/profiles/${id}`, {
        method: 'DELETE',
      }),
  },
};

export { ApiError };
