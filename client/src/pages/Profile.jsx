import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';

export default function Profile() {
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState({ name: '' });
  const [universities, setUniversities] = useState([]);
  const [selectedUni, setSelectedUni] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [requestingMod, setRequestingMod] = useState(false);

  useEffect(() => {
    if (user) {
      setForm({ name: user.name || '' });
      setSelectedUni(user.university_id || '');
    }
    fetchUniversities();
  }, [user]);

  const fetchUniversities = async () => {
    try {
      const { data } = await api.get('/universities');
      setUniversities(data.universities);
    } catch (err) {
      console.error('Failed to load universities');
    }
  };

  const errMsg = (err, fallback) => {
    const e = err?.response?.data?.error;
    if (typeof e === 'string') return e;
    if (e && typeof e.message === 'string') return e.message;
    return fallback;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const { data } = await api.put('/users/profile', {
        name: form.name,
        university_id: selectedUni,
      });
      updateUser({ ...user, ...data.user });
      setMessage('Profile updated!');
    } catch (err) {
      setMessage(errMsg(err, 'Failed to update profile.'));
    } finally {
      setSaving(false);
    }
  };

  const requestModerator = async () => {
    setRequestingMod(true);
    try {
      await api.post('/admin/request-moderator');
      setMessage('Moderator request submitted! An admin will review it.');
    } catch (err) {
      setMessage(errMsg(err, 'Request failed.'));
    } finally {
      setRequestingMod(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Profile Settings</h1>

      <form onSubmit={handleSave} className="card space-y-5 max-w-lg">
        {message && (
          <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-700">{message}</div>
        )}

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
          <input type="text" className="input-field" value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">University</label>
          <select className="input-field" value={selectedUni} onChange={(e) => setSelectedUni(e.target.value)}>
            <option value="">Select university</option>
            {universities.map((uni) => (
              <option key={uni.id} value={uni.id}>{uni.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3">
          <button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
          <span className="text-sm text-gray-500 capitalize">Role: {user?.role}</span>
        </div>
      </form>

      {/* Request moderator role */}
      {user?.role === 'student' && (
        <div className="card max-w-lg mt-6">
          <h3 className="font-semibold text-gray-900 mb-2">Become a Moderator</h3>
          <p className="text-sm text-gray-600 mb-3">As a moderator, you can create channels and post content for your university.</p>
          <button
            onClick={requestModerator}
            disabled={requestingMod}
            className="btn-secondary disabled:opacity-50"
          >
            {requestingMod ? 'Submitting...' : 'Request Moderator Role'}
          </button>
        </div>
      )}
    </div>
  );
}
