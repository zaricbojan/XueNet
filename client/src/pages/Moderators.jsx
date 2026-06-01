import { useState, useEffect } from 'react';
import api from '../utils/api';

// US-07: Display list of moderators for the user's university so students
// can contact them. WeChat code is NOT shown here (handled separately when
// the WeChat integration lands).
export default function Moderators() {
  const [moderators, setModerators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchModerators();
  }, []);

  const fetchModerators = async () => {
    try {
      const { data } = await api.get('/users/moderators');
      setModerators(data.moderators);
    } catch (err) {
      setError('Failed to load moderators.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Contact a Moderator</h1>
      <p className="text-sm text-gray-500 mb-6">
        Moderators from your university can answer questions and help you navigate XueNet.
      </p>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 mb-4">
          {error}
        </div>
      )}

      {moderators.length === 0 ? (
        <p className="text-center text-gray-500 py-12">
          No moderators have been assigned to your university yet.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {moderators.map((m) => (
            <article key={m.id} className="card">
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-semibold text-lg shrink-0 overflow-hidden">
                  {m.name?.charAt(0).toUpperCase() || '?'}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-gray-900">{m.name}</h3>
                  <a
                    href={`mailto:${m.email}`}
                    className="text-sm text-primary-600 hover:underline break-all"
                    aria-label={`Email ${m.name}`}
                  >
                    ✉️ {m.email}
                  </a>
                  <p className="mt-2 text-xs text-gray-400 italic">
                    WeChat contact coming soon
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
