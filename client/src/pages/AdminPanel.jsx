import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';

export default function AdminPanel() {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [moderators, setModerators] = useState([]);
  const [loading, setLoading] = useState(true);

  // Add-new-moderator search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (user?.role === 'admin') {
      fetchAll();
    }
  }, [user]);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [reqRes, modRes] = await Promise.all([
        api.get('/admin/moderator-requests'),
        api.get('/admin/moderators'),
      ]);
      setRequests(reqRes.data.requests);
      setModerators(modRes.data.moderators);
    } catch (err) {
      console.error('Failed to fetch admin data');
    } finally {
      setLoading(false);
    }
  };

  const handleDecision = async (requestId, status) => {
    try {
      await api.put(`/admin/moderator-requests/${requestId}`, { status });
      // Refresh both lists (if approved, the new moderator should show in the moderators list)
      fetchAll();
    } catch (err) {
      alert('Decision failed.');
    }
  };

  const handleRemoveModerator = async (userId, name) => {
    if (!window.confirm(`Remove moderator role from "${name}"?`)) return;
    try {
      await api.delete(`/admin/moderators/${userId}`);
      setModerators(moderators.filter((m) => m.id !== userId));
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to remove moderator.');
    }
  };

  const handleSearchUsers = async () => {
    if (searchQuery.trim().length < 2) return;
    setSearching(true);
    try {
      const { data } = await api.get('/admin/users/search', { params: { q: searchQuery } });
      setSearchResults(data.users);
    } catch (err) {
      alert('Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handlePromoteUser = async (userId, name) => {
    if (!window.confirm(`Promote "${name}" to moderator?`)) return;
    try {
      await api.post(`/admin/moderators/${userId}`);
      setSearchResults(searchResults.filter((u) => u.id !== userId));
      setSearchQuery('');
      fetchAll();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to promote user.');
    }
  };

  if (user?.role !== 'admin') {
    return <p className="text-center text-gray-500 py-12">Access denied. Admin only.</p>;
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <h1 className="text-2xl font-bold text-gray-900">Admin Panel</h1>

      {/* ====== Pending requests ====== */}
      <section>
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Pending Moderator Requests</h2>
        {requests.length === 0 ? (
          <p className="text-gray-500">No pending requests.</p>
        ) : (
          <div className="space-y-4">
            {requests.map((req) => (
              <div key={req.id} className="card flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-gray-900">{req.name}</p>
                  <p className="text-sm text-gray-500">{req.email}</p>
                  {req.created_at && (
                    <p className="text-xs text-gray-400 mt-1">
                      Requested {new Date(req.created_at).toLocaleDateString()}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleDecision(req.id, 'approved')}
                    className="px-3 py-1.5 bg-green-100 text-green-700 rounded-lg text-sm font-medium hover:bg-green-200"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => handleDecision(req.id, 'rejected')}
                    className="px-3 py-1.5 bg-red-100 text-red-700 rounded-lg text-sm font-medium hover:bg-red-200"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ====== Current Moderators (US-17) ====== */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-800">Current Moderators</h2>
          <span className="text-sm text-gray-500">{moderators.length} total</span>
        </div>

        {moderators.length === 0 ? (
          <p className="text-gray-500">No moderators yet.</p>
        ) : (
          <div className="space-y-3">
            {moderators.map((mod) => (
              <div key={mod.id} className="card flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-gray-900">{mod.name}</p>
                  <p className="text-sm text-gray-500">{mod.email}</p>
                  {mod.university_name && (
                    <p className="text-xs text-gray-400 mt-1">{mod.university_name}</p>
                  )}
                </div>
                <button
                  onClick={() => handleRemoveModerator(mod.id, mod.name)}
                  className="px-3 py-1.5 bg-red-50 text-red-600 rounded-lg text-sm font-medium hover:bg-red-100"
                  aria-label={`Remove moderator role from ${mod.name}`}
                >
                  🗑️ Remove moderator
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ====== Add new moderator (US-17) ====== */}
      <section>
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Add New Moderator</h2>
        <div className="card space-y-3">
          <p className="text-sm text-gray-600">
            Search for a student by name or email and promote them to moderator.
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Search by name or email..."
              className="input-field flex-1"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleSearchUsers())}
            />
            <button
              onClick={handleSearchUsers}
              disabled={searching || searchQuery.trim().length < 2}
              className="btn-primary disabled:opacity-50"
            >
              {searching ? 'Searching…' : 'Search'}
            </button>
          </div>

          {searchResults.length > 0 && (
            <div className="space-y-2 pt-2">
              {searchResults.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-3 p-3 bg-gray-50 rounded-lg"
                >
                  <div>
                    <p className="text-sm font-medium text-gray-900">{u.name}</p>
                    <p className="text-xs text-gray-500">
                      {u.email} • <span className="capitalize">{(u.roles || []).join(', ') || 'student'}</span>
                    </p>
                  </div>
                  {(u.roles || []).includes('moderator') ? (
                    <span className="text-xs text-gray-400 italic">Already moderator</span>
                  ) : (
                    <button
                      onClick={() => handlePromoteUser(u.id, u.name)}
                      className="px-3 py-1.5 bg-green-100 text-green-700 rounded-lg text-sm font-medium hover:bg-green-200"
                    >
                      ⬆️ Promote
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
