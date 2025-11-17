import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';

export default function AnalysisPage() {
  const [showCreateModal, setShowCreateModal] = useState(false);

  // For MVP, we'll fetch from the analyzer service directly
  // In production, this would go through the backend collector
  const { data, isLoading } = useQuery({
    queryKey: ['analysis-jobs'],
    queryFn: async () => {
      const response = await fetch('http://localhost:8000/analysis/jobs');
      return response.json();
    },
    refetchInterval: 5000, // Poll every 5 seconds for status updates
  });

  const jobs = data || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Analysis</h1>
          <p className="mt-2 text-gray-600">
            Run statistical tests on collected entropy data
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="btn-primary"
        >
          New Analysis
        </button>
      </div>

      {/* Available Tests Info */}
      <div className="card">
        <h2 className="text-lg font-semibold mb-3">Available Tests</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <h4 className="font-medium text-gray-900">Frequency Test</h4>
            <p className="text-gray-600">Checks proportion of 1s vs 0s (NIST SP 800-22)</p>
          </div>
          <div>
            <h4 className="font-medium text-gray-900">Entropy Test</h4>
            <p className="text-gray-600">Shannon entropy estimation</p>
          </div>
          <div>
            <h4 className="font-medium text-gray-900">Runs Test</h4>
            <p className="text-gray-600">Checks for expected number of bit runs</p>
          </div>
          <div>
            <h4 className="font-medium text-gray-900">Autocorrelation</h4>
            <p className="text-gray-600">Detects patterns over time within a device</p>
          </div>
          <div>
            <h4 className="font-medium text-gray-900">Cross-Correlation</h4>
            <p className="text-gray-600">Detects spatial coherence between devices</p>
          </div>
        </div>
      </div>

      {/* Jobs List */}
      <div className="card">
        <h2 className="text-xl font-semibold mb-4">Recent Jobs</h2>

        {isLoading ? (
          <div className="text-center py-8 text-gray-500">Loading jobs...</div>
        ) : jobs.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-gray-500 mb-4">No analysis jobs yet</p>
            <button onClick={() => setShowCreateModal(true)} className="btn-primary">
              Run Your First Analysis
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead>
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Tests
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Time Range
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Created
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {jobs.map((job: any) => (
                  <tr key={job.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`badge ${
                          job.status === 'completed'
                            ? 'badge-success'
                            : job.status === 'failed'
                            ? 'badge-error'
                            : job.status === 'running'
                            ? 'badge-info'
                            : 'badge-warning'
                        }`}
                      >
                        {job.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">
                      {job.test_names.join(', ')}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {new Date(job.time_range_start).toLocaleDateString()} -{' '}
                      {new Date(job.time_range_end).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {new Date(job.created_at).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <Link
                        to={`/analysis/${job.id}`}
                        className="text-primary-600 hover:text-primary-700"
                      >
                        View Results →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCreateModal && (
        <CreateAnalysisModal onClose={() => setShowCreateModal(false)} />
      )}
    </div>
  );
}

function CreateAnalysisModal({ onClose }: { onClose: () => void }) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [tests, setTests] = useState<string[]>(['frequency', 'entropy']);
  const [loading, setLoading] = useState(false);

  const availableTests = [
    { value: 'frequency', label: 'Frequency Test' },
    { value: 'entropy', label: 'Entropy Test' },
    { value: 'runs', label: 'Runs Test' },
    { value: 'autocorrelation', label: 'Autocorrelation' },
    { value: 'cross_correlation', label: 'Cross-Correlation' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Call analyzer API directly (in production, this would go through backend)
      const response = await fetch('http://localhost:8000/analysis/jobs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': 'dev-api-key', // TODO: Get from config
        },
        body: JSON.stringify({
          time_range_start: new Date(startDate).toISOString(),
          time_range_end: new Date(endDate).toISOString(),
          test_names: tests,
          parameters: {},
        }),
      });

      if (response.ok) {
        onClose();
        window.location.reload(); // Refresh to show new job
      } else {
        alert('Failed to create analysis job');
      }
    } catch (error) {
      console.error('Error creating analysis:', error);
      alert('Error creating analysis job');
    } finally {
      setLoading(false);
    }
  };

  const toggleTest = (test: string) => {
    setTests(prev =>
      prev.includes(test) ? prev.filter(t => t !== test) : [...prev, test]
    );
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-lg w-full p-6">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">Create Analysis Job</h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Start Date *
            </label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="input"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              End Date *
            </label>
            <input
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="input"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Tests to Run *
            </label>
            <div className="space-y-2">
              {availableTests.map(test => (
                <label key={test.value} className="flex items-center">
                  <input
                    type="checkbox"
                    checked={tests.includes(test.value)}
                    onChange={() => toggleTest(test.value)}
                    className="mr-2"
                  />
                  <span className="text-sm">{test.label}</span>
                </label>
              ))}
            </div>
          </div>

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
              disabled={loading || tests.length === 0}
              className="flex-1 btn-primary"
            >
              {loading ? 'Creating...' : 'Create Job'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
