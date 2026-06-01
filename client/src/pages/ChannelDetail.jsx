import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';

export default function ChannelDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [channel, setChannel] = useState(null);
  const [tags, setTags] = useState([]);
  const [labels, setLabels] = useState([]); // US-14
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showNewPost, setShowNewPost] = useState(false);
  const [newPost, setNewPost] = useState({ title: '', content: '', is_announcement: false });
  const [files, setFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  // US-14: which label the moderator is targeting on the next post (single FK in new schema)
  const [selectedLabelId, setSelectedLabelId] = useState(null);

  // Helper: estrae sempre una stringa di errore (anche se backend manda { error: { message } })
  const errMsg = (err, fallback) => {
    const e = err?.response?.data?.error;
    if (typeof e === 'string') return e;
    if (e && typeof e.message === 'string') return e.message;
    return fallback;
  };

  // US-14: label management UI state (moderator only)
  const [showLabelManager, setShowLabelManager] = useState(false);
  const [newLabelName, setNewLabelName] = useState('');
  const [subscribers, setSubscribers] = useState([]);
  const [subsLoaded, setSubsLoaded] = useState(false);

  useEffect(() => {
    fetchChannel();
    fetchPosts();
  }, [id]);

  const fetchChannel = async () => {
    try {
      const { data } = await api.get(`/channels/${id}`);
      setChannel(data.channel);
      setTags(data.tags || []);
      setLabels(data.labels || []);
    } catch (err) {
      console.error('Failed to fetch channel', err);
    }
  };

  const fetchPosts = async () => {
    try {
      const { data } = await api.get('/posts', { params: { channel_id: id } });
      setPosts(data.posts);
    } catch (err) {
      console.error('Failed to fetch posts');
    } finally {
      setLoading(false);
    }
  };

  const fetchSubscribers = async () => {
    try {
      const { data } = await api.get(`/channels/${id}/labels/subscribers/list`);
      setSubscribers(data.subscribers);
      setSubsLoaded(true);
    } catch (err) {
      console.error('Failed to fetch subscribers');
    }
  };

  const toggleSubscription = async () => {
    try {
      const { data } = await api.post(`/channels/${id}/subscribe`);
      setChannel({ ...channel, is_subscribed: data.subscribed });
    } catch (err) {
      console.error('Subscription toggle failed');
    }
  };

  const handleDeleteChannel = async () => {
    const confirmed = window.confirm(`Delete channel "${channel?.name}"? This removes all its posts. This cannot be undone.`);
    if (!confirmed) return;
    try {
      await api.delete(`/channels/${id}`);
      navigate('/channels');
    } catch (err) {
      alert(errMsg(err, 'Failed to delete channel.'));
    }
  };

  const canDeleteChannel = user?.role === 'admin' || (user?.role === 'moderator' && channel?.created_by === user?.id);
  // Only the channel's own moderator (or any admin) manages its labels
  const canManageLabels = user?.role === 'admin' || (user?.role === 'moderator' && channel?.created_by === user?.id);
  const canPost = user?.role === 'moderator' || user?.role === 'admin';

  const handleCreatePost = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', newPost.title);
      formData.append('content', newPost.content);
      formData.append('channel_id', id);
      formData.append('is_announcement', newPost.is_announcement ? 'true' : 'false');
      // New schema: a post targets at most ONE label (to_label FK)
      if (selectedLabelId) {
        formData.append('to_label', selectedLabelId);
      }
      for (const file of files) {
        formData.append('files', file);
      }

      await api.post('/posts', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setShowNewPost(false);
      setNewPost({ title: '', content: '', is_announcement: false });
      setFiles([]);
      setSelectedLabelId(null);
      fetchPosts();
    } catch (err) {
      alert(errMsg(err, 'Failed to create post.'));
    } finally {
      setSubmitting(false);
    }
  };

  // ------- US-14 label management actions -------
  const handleCreateLabel = async (e) => {
    e.preventDefault();
    const name = newLabelName.trim();
    if (!name) return;
    try {
      const { data } = await api.post(`/channels/${id}/labels`, { name });
      setLabels((prev) => [...prev, { ...data.label, subscriber_count: 0 }]);
      setNewLabelName('');
    } catch (err) {
      alert(errMsg(err, 'Failed to create label.'));
    }
  };

  const handleDeleteLabel = async (labelId) => {
    if (!window.confirm('Delete this label? Subscribers will lose this label and any targeted posts will revert to all subscribers.')) return;
    try {
      await api.delete(`/channels/${id}/labels/${labelId}`);
      setLabels((prev) => prev.filter((l) => l.id !== labelId));
      // Also strip the label from the locally-cached subscriber list
      setSubscribers((prev) =>
        prev.map((s) => ({ ...s, labels: s.labels.filter((l) => l.id !== labelId) }))
      );
    } catch (err) {
      alert(errMsg(err, 'Failed to delete label.'));
    }
  };

  const toggleSubscriberLabel = async (subscriberId, label) => {
    const hasLabel = subscribers
      .find((s) => s.id === subscriberId)
      ?.labels.some((l) => l.id === label.id);
    try {
      if (hasLabel) {
        await api.delete(`/channels/${id}/labels/subscribers/${subscriberId}/labels/${label.id}`);
      } else {
        await api.post(`/channels/${id}/labels/subscribers/${subscriberId}/assign`, { label_id: label.id });
      }
      setSubscribers((prev) =>
        prev.map((s) => {
          if (s.id !== subscriberId) return s;
          if (hasLabel) {
            return { ...s, labels: s.labels.filter((l) => l.id !== label.id) };
          }
          return { ...s, labels: [...s.labels, label] };
        })
      );
    } catch (err) {
      alert(errMsg(err, 'Failed to update label.'));
    }
  };

  if (loading) {
    return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div></div>;
  }

  return (
    <div>
      {/* Channel header */}
      <div className="flex items-start justify-between mb-6 gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{channel?.name}</h1>
          {channel?.description && <p className="text-gray-600 mt-1">{channel.description}</p>}
        </div>
        <div className="flex flex-col sm:flex-row gap-2 items-end">
          <button
            onClick={toggleSubscription}
            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
              channel?.is_subscribed
                ? 'bg-primary-100 text-primary-700 hover:bg-primary-200'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {channel?.is_subscribed ? 'Subscribed ✓' : 'Subscribe'}
          </button>
          {canDeleteChannel && (
            <button
              onClick={handleDeleteChannel}
              className="px-3 py-2 rounded-full text-sm font-medium bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
              aria-label="Delete channel"
            >
              🗑️ Delete
            </button>
          )}
        </div>
      </div>

      {/* Tags */}
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-6">
          {tags.map((tag) => (
            <span key={tag.id} className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm">
              {tag.name}
            </span>
          ))}
        </div>
      )}

      {/* US-14: Label management (moderator who owns this channel) */}
      {canManageLabels && (
        <section className="card mb-6">
          <button
            type="button"
            onClick={() => {
              const next = !showLabelManager;
              setShowLabelManager(next);
              if (next && !subsLoaded) fetchSubscribers();
            }}
            className="flex items-center justify-between w-full text-left"
            aria-expanded={showLabelManager}
          >
            <span className="font-semibold text-gray-900">
              🏷️ Manage subscriber labels
              <span className="ml-2 text-xs text-gray-500 font-normal">
                ({labels.length} label{labels.length === 1 ? '' : 's'})
              </span>
            </span>
            <span className="text-gray-400">{showLabelManager ? '−' : '+'}</span>
          </button>

          {showLabelManager && (
            <div className="mt-4 space-y-4 border-t border-gray-100 pt-4">
              <p className="text-sm text-gray-600">
                Define labels for your subscribers (e.g., <em>First Year</em>, <em>Exchange</em>) and assign them. You'll be able to target announcements to specific labels.
              </p>

              {/* Existing labels */}
              <div>
                <div className="flex flex-wrap gap-2 mb-3">
                  {labels.map((l) => (
                    <span
                      key={l.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-primary-50 text-primary-700 rounded-full text-sm"
                    >
                      {l.name}
                      <span className="text-xs text-primary-500">· {l.subscriber_count ?? 0}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteLabel(l.id)}
                        className="ml-1 text-primary-400 hover:text-red-500"
                        aria-label={`Delete label ${l.name}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {labels.length === 0 && (
                    <p className="text-sm text-gray-400 italic">No labels yet.</p>
                  )}
                </div>

                <form onSubmit={handleCreateLabel} className="flex gap-2">
                  <input
                    type="text"
                    value={newLabelName}
                    onChange={(e) => setNewLabelName(e.target.value)}
                    placeholder="New label name"
                    className="input-field flex-1 text-sm"
                    maxLength={100}
                  />
                  <button
                    type="submit"
                    disabled={!newLabelName.trim()}
                    className="btn-primary text-sm disabled:opacity-50"
                  >
                    Add label
                  </button>
                </form>
              </div>

              {/* Subscribers table */}
              {labels.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-gray-700 mb-2">
                    Assign labels to subscribers
                  </h3>
                  {!subsLoaded ? (
                    <div className="text-sm text-gray-500">Loading subscribers...</div>
                  ) : subscribers.length === 0 ? (
                    <p className="text-sm text-gray-400 italic">No subscribers yet.</p>
                  ) : (
                    <div className="overflow-x-auto -mx-2">
                      <table className="min-w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs uppercase text-gray-500 border-b border-gray-100">
                            <th className="px-2 py-2 font-medium">Subscriber</th>
                            {labels.map((l) => (
                              <th key={l.id} className="px-2 py-2 font-medium whitespace-nowrap">
                                {l.name}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {subscribers.map((s) => (
                            <tr key={s.id} className="border-b border-gray-50">
                              <td className="px-2 py-2">
                                <div className="font-medium text-gray-800">{s.name}</div>
                                <div className="text-xs text-gray-400">{s.email}</div>
                              </td>
                              {labels.map((l) => {
                                const has = s.labels.some((x) => x.id === l.id);
                                return (
                                  <td key={l.id} className="px-2 py-2">
                                    <button
                                      type="button"
                                      onClick={() => toggleSubscriberLabel(s.id, l)}
                                      className={`w-6 h-6 rounded border flex items-center justify-center text-xs ${
                                        has
                                          ? 'bg-primary-600 border-primary-600 text-white'
                                          : 'border-gray-300 text-transparent hover:border-primary-400'
                                      }`}
                                      aria-label={`${has ? 'Remove' : 'Add'} label ${l.name} for ${s.name}`}
                                      aria-pressed={has}
                                    >
                                      ✓
                                    </button>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* New Post button (moderator/admin) */}
      {canPost && (
        <button
          onClick={() => setShowNewPost(!showNewPost)}
          className="btn-primary mb-6"
        >
          + New Post
        </button>
      )}

      {/* New post form */}
      {showNewPost && (
        <form onSubmit={handleCreatePost} className="card mb-6 space-y-4">
          <input type="text" placeholder="Post title" className="input-field"
            value={newPost.title} onChange={(e) => setNewPost({ ...newPost, title: e.target.value })} required />
          <textarea placeholder="Post content..." className="input-field min-h-[100px]"
            value={newPost.content} onChange={(e) => setNewPost({ ...newPost, content: e.target.value })} />

          {/* File upload (US-06) */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Attach files (images, PDFs, documents — up to 5)
            </label>
            <input
              type="file"
              multiple
              accept="image/*,application/pdf,.doc,.docx"
              onChange={(e) => setFiles(Array.from(e.target.files).slice(0, 5))}
              className="block w-full text-sm text-gray-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100"
            />
            {files.length > 0 && (
              <ul className="mt-2 text-xs text-gray-600">
                {files.map((f, i) => (
                  <li key={i}>📎 {f.name} ({(f.size / 1024).toFixed(1)} KB)</li>
                ))}
              </ul>
            )}
          </div>

          {/* Announcement checkbox (US-12) */}
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={newPost.is_announcement}
              onChange={(e) => setNewPost({ ...newPost, is_announcement: e.target.checked })}
              className="w-4 h-4 rounded border-gray-300"
            />
            <span className="text-sm text-gray-700">
              📢 Mark as <strong>announcement</strong> (highlights this post for subscribers)
            </span>
          </label>

          {/* US-14: Single target label (new schema: posts.to_label FK) */}
          {labels.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Audience
                <span className="text-gray-400 font-normal"> — leave empty for all subscribers</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {labels.map((l) => {
                  const checked = selectedLabelId === l.id;
                  return (
                    <button
                      type="button"
                      key={l.id}
                      onClick={() => setSelectedLabelId(checked ? null : l.id)}
                      className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                        checked
                          ? 'bg-primary-600 text-white border-primary-600'
                          : 'bg-white text-gray-700 border-gray-300 hover:border-primary-400'
                      }`}
                      aria-pressed={checked}
                    >
                      {checked ? '✓ ' : ''}{l.name}
                    </button>
                  );
                })}
              </div>
              {selectedLabelId && (
                <p className="text-xs text-gray-500 mt-2">
                  Only subscribers with this label will see this post.
                </p>
              )}
            </div>
          )}

          <div className="flex gap-2">
            <button type="submit" disabled={submitting} className="btn-primary disabled:opacity-50">
              {submitting ? 'Publishing…' : 'Publish'}
            </button>
            <button type="button" onClick={() => setShowNewPost(false)} className="btn-secondary">Cancel</button>
          </div>
        </form>
      )}

      {/* Posts list */}
      <div className="space-y-4">
        {posts.map((post) => (
          <article
            key={post.id}
            className={`card ${post.is_announcement ? 'border-l-4 border-l-amber-400 bg-amber-50/40' : ''}`}
          >
            <div className="flex flex-wrap items-center gap-2 mb-2">
              {post.is_announcement && (
                <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                  📢 Announcement
                </span>
              )}
              {post.to_label_name && (
                <span
                  className="inline-block text-xs font-semibold uppercase tracking-wide text-white px-2 py-0.5 rounded"
                  style={{ backgroundColor: post.to_label_color || '#2563eb' }}
                >
                  → {post.to_label_name}
                </span>
              )}
            </div>
            <Link to={`/posts/${post.id}`}>
              <h3 className="font-semibold text-gray-900 hover:text-primary-600">{post.title}</h3>
            </Link>
            <p className="text-sm text-gray-500 mt-1">{post.author_name} • {new Date(post.created_at).toLocaleDateString()}</p>
          </article>
        ))}
        {posts.length === 0 && <p className="text-center text-gray-500 py-8">No posts in this channel yet.</p>}
      </div>
    </div>
  );
}
