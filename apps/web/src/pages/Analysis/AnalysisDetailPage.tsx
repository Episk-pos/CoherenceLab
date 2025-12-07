import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { AnalysisJob, AnalysisResult } from '@/lib/database.types';

type JobWithResults = AnalysisJob & { results: AnalysisResult[] };

export default function AnalysisDetailPage() {
  const { id } = useParams<{ id: string }>();

  const { data, isLoading } = useQuery<JobWithResults>({
    queryKey: ['analysis-job', id],
    queryFn: () => api.analysis.getJob(id!),
    refetchInterval: (query) => {
      const data = query.state.data;
      // Stop polling if job is completed or failed
      return data?.status === 'completed' || data?.status === 'failed' ? false : 3000;
    },
  });

  if (isLoading) {
    return <div className="text-center py-12 text-gray-500">Loading analysis...</div>;
  }

  if (!data) {
    return <div className="text-center py-12 text-gray-500">Analysis not found</div>;
  }

  const job = data;
  const results = data.results || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-4">
        <Link to="/analysis" className="text-primary-600 hover:text-primary-700">
          ← Back to Analysis
        </Link>
      </div>

      {/* Job Info */}
      <div className="card">
        <div className="flex items-start justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Analysis Job</h1>
            <p className="text-gray-600 mt-1">Job ID: {job.id}</p>
          </div>
          <span
            className={`badge text-base ${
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
        </div>

        <div className="grid grid-cols-2 gap-6">
          <div>
            <div className="text-sm text-gray-500 mb-1">Tests</div>
            <div className="font-medium">{job.test_names.join(', ')}</div>
          </div>
          <div>
            <div className="text-sm text-gray-500 mb-1">Time Range</div>
            <div className="font-medium">
              {new Date(job.time_range_start).toLocaleDateString()} -{' '}
              {new Date(job.time_range_end).toLocaleDateString()}
            </div>
          </div>
          <div>
            <div className="text-sm text-gray-500 mb-1">Created</div>
            <div className="font-medium">{new Date(job.created_at).toLocaleString()}</div>
          </div>
          {job.completed_at && (
            <div>
              <div className="text-sm text-gray-500 mb-1">Completed</div>
              <div className="font-medium">{new Date(job.completed_at).toLocaleString()}</div>
            </div>
          )}
        </div>

        {job.error_message && (
          <div className="mt-4 bg-red-50 border border-red-200 rounded-md p-4">
            <div className="text-sm font-medium text-red-800">Error:</div>
            <div className="text-sm text-red-600 mt-1">{job.error_message}</div>
          </div>
        )}
      </div>

      {/* Results */}
      {job.status === 'running' && (
        <div className="card text-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Analysis in progress...</p>
        </div>
      )}

      {job.status === 'completed' && results.length === 0 && (
        <div className="card text-center py-12">
          <p className="text-gray-600">No results available</p>
        </div>
      )}

      {results.length > 0 && (
        <div className="space-y-4">
          {results.map((result) => {
            const summary = result.summary as Record<string, unknown>;
            const metrics = result.metrics as Record<string, unknown>;

            return (
              <div key={result.id} className="card">
                <div className="flex items-start justify-between mb-4">
                  <h3 className="text-lg font-semibold text-gray-900 capitalize">
                    {result.test_name.replace('_', ' ')} Test
                  </h3>
                  {summary.pass !== undefined && (
                    <span className={`badge ${summary.pass ? 'badge-success' : 'badge-error'}`}>
                      {summary.pass ? 'PASS' : 'FAIL'}
                    </span>
                  )}
                </div>

                {result.device_id && (
                  <div className="text-sm text-gray-600 mb-3">
                    Device: {result.device_id}
                  </div>
                )}

                {/* Summary */}
                <div className="bg-gray-50 rounded-md p-4 mb-4">
                  <h4 className="text-sm font-medium text-gray-700 mb-2">Summary</h4>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    {Object.entries(summary).map(([key, value]) => (
                      <div key={key}>
                        <span className="text-gray-500">{key}:</span>{' '}
                        <span className="font-medium">
                          {typeof value === 'number' ? value.toFixed(6) : String(value)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Metrics */}
                {Object.keys(metrics).length > 0 && (
                  <div>
                    <h4 className="text-sm font-medium text-gray-700 mb-2">Detailed Metrics</h4>
                    <pre className="bg-gray-50 rounded-md p-4 text-xs overflow-x-auto">
                      {JSON.stringify(metrics, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Interpretation Guide */}
      <div className="card">
        <h3 className="text-lg font-semibold mb-3">Interpretation Guide</h3>
        <div className="space-y-3 text-sm">
          <div>
            <strong>P-Value:</strong> Statistical significance (≥0.01 = pass). Higher values indicate
            better randomness.
          </div>
          <div>
            <strong>Entropy Ratio:</strong> Proportion of maximum possible entropy (≥0.95 = good).
            Closer to 1.0 indicates better randomness.
          </div>
          <div>
            <strong>Correlation:</strong> For autocorrelation and cross-correlation, values near 0
            indicate independence. High correlation may indicate patterns or non-randomness.
          </div>
          <div>
            <strong>Cross-Correlation:</strong> Correlation between different devices. In normal
            circumstances, should be near zero. Significant correlation across devices may indicate:
            <ul className="list-disc list-inside ml-4 mt-1">
              <li>Shared environmental factors</li>
              <li>Synchronized clocks/patterns</li>
              <li>Potential coherence phenomena (interesting for research!)</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
