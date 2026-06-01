import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';

export default function Channels() {
  const { user } = useAuth();
  const [channels, setChannels] = useState([]);
  // US-03: Channels from other universities the user is still subscribed to
  const [otherUniSubs, setOtherUniSubs] = useState([]);
  const [loading, setLoading] = useState(true);

  // US-11: Create channel form state
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [form, setForm] = useState({ name: '', description: '', tags: '' });

  const canCreate = user?.role === 'moderator' || user?.role === 'admin';

  useEffect(() => {
    fetchChannels();
  }, []);

  const fetchChannels = async () => {
    try {
      const [{ data: home }, { data: subs }] = await Promise.all([
        api.get('/channels'),
        api.get('/channels/subscribed'),
      ]);
      setChannels(home.channels);
      // Only keep subscriptions whose channel belongs to a different uni
      setOtherUniSubs(subs.channels.filter((c) => c.is_other_university));
    } catch (err) {
      console.error('Failed to fetch channels');
    } finally {
      setLoading(false);
    }
  };

  const toggleSubscription = async (channelId, fromOtherUni = false) => {
    try {
      const { data } = await api.post(`/channels/${channelId}/subscribe`);
      if (fromOtherUni) {
        // If they unsubscribed from the old-uni channel, remove it from the list
        setOtherUniSubs((prev) =>
          data.subscribed
            ? prev.map((c) => (c.id === channelId ? { ...c, is_subscribed: true } : c))
            : prev.filter((c) => c.id !== channelId)
        );
      } else {
        setChannels((prev) =>
          prev.map((c) => (c.id === channelId ? { ...c, is_subscribed: data.subscribed } : c))
        );
      }
    } catch (err) {
      console.error('Subscription toggle failed');
    }
  };

  const handleCreateChannel = async (e) => {
    e.preventDefault();
    setCreating(true);
    setCreateError('');
    try {
      const tags = form.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const { data } = await api.post('/channels', {
        name: form.name.trim(),
        description: form.description.trim() || null,
        tags,
      });
      // Optimistically add to the list
      setChannels((prev) => [
        { ...data.channel, subscriber_count: 0, is_subscribed: false },
        ...prev,
      ]);
      setShowCreate(false);
      setForm({ name: '', description: '', tags: '' });
    } catch (err) {
      setCreateError(err.response?.data?.error || 'Failed to create channel.');
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div></div>;
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6 gap-3 flex-wrap">
        <h1 className="text-2xl font-bold text-gray-900">All Channels</h1>
        {canCreate && (
          <button
            onClick={() => {
              setShowCreate(!showCreate);
              setCreateError('');
            }}
            className="btn-primary text-sm"
            aria-expanded={showCreate}
          >
            {showCreate ? 'Cancel' : '+ New Channel'}
          </button>
        )}
      </div>

      {/* US-11: Create channel form */}
      {showCreate && canCreate && (
        <form onSubmit={handleCreateChannel} className="card mb-6 space-y-4">
          {createError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
              {createError}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Channel name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={150}
              className="input-field"
              placeholder="e.g., Visa & Residence Permit"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea
              className="input-field min-h-[70px]"
              placeholder="What is this channel about?"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Tags <span className="text-gray-400 font-normal">(comma-separated, optional)</span>
            </label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g., Travel, Health, Housing"
              value={form.tags}
              onChange={(e) => setForm({ ...form, tags: e.target.value })}
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={creating || !form.name.trim()} className="btn-primary disabled:opacity-50">
              {creating ? 'Creating...' : 'Create Channel'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCreate(false);
                setCreateError('');
              }}
              className="btn-secondary"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {channels.map((channel) => (
          <div key={channel.id} className="card">
            <div className="flex items-start justify-between">
              <Link to={`/channels/${channel.id}`} className="flex-1">
                <h3 className="font-semibold text-gray-900 hover:text-primary-600 transition-colors">
                  {channel.name}
                </h3>
                {channel.description && (
                  <p className="text-sm text-gray-500 mt-1 line-clamp-2">{channel.description}</p>
                )}
                <p className="text-xs text-gray-400 mt-2">{channel.subscriber_count} subscribers</p>
              </Link>
              <button
                onClick={() => toggleSubscription(channel.id)}
                className={`ml-3 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                  channel.is_subscribed
                    ? 'bg-primary-100 text-primary-700 hover:bg-primary-200'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
                aria-label={channel.is_subscribed ? `Unsubscribe from ${channel.name}` : `Subscribe to ${channel.name}`}
              >
                {channel.is_subscribed ? 'Subscribed ✓' : 'Subscribe'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {channels.length === 0 && (
        <p className="text-center text-gray-500 py-12">
          No channels available for your university yet.
          {canCreate && ' Create the first one!'}
        </p>
      )}

      {/* US-03: Subscriptions kept from a previous university */}
      {otherUniSubs.length > 0 && (
        <section className="mt-10">
          <div className="flex items-baseline gap-2 mb-3">
            <h2 className="text-lg font-semibold text-gray-900">From your previous universities</h2>
            <span className="text-xs text-gray-500">
              ({otherUniSubs.length}) — still subscribed
            </span>
          </div>
          <p className="text-sm text-gray-500 mb-4">
            You stayed subscribed to these channels after changing universities. Posts from them still appear in your Home Feed.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {otherUniSubs.map((channel) => (
              <div key={channel.id} className="card border-dashed">
                <div className="flex items-start justify-between">
                  <Link to={`/channels/${channel.id}`} className="flex-1">
                    <h3 className="font-semibold text-gray-900 hover:text-primary-600 transition-colors">
                      {channel.name}
                    </h3>
                    {channel.description && (
                      <p className="text-sm text-gray-500 mt-1 line-clamp-2">{channel.description}</p>
                    )}
                    <p className="text-xs text-amber-700 mt-2">
                      🏫 {channel.university_name || 'Other university'}
                    </p>
                  </Link>
                  <button
                    onClick={() => toggleSubscription(channel.id, true)}
                    className="ml-3 px-3 py-1.5 rounded-full text-xs font-medium bg-primary-100 text-primary-700 hover:bg-primary-200"
                    aria-label={`Unsubscribe from ${channel.name}`}
                  >
                    Subscribed ✓
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
