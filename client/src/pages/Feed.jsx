import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import api from '../utils/api';

export default function Feed() {
  const [posts, setPosts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  // Ignore stale responses if user types fast (US-15)
  const requestIdRef = useRef(0);

  const fetchPosts = async (searchQuery = '') => {
    const requestId = ++requestIdRef.current;
    if (searchQuery) setSearching(true);
    else setLoading(true);
    try {
      const params = searchQuery ? { search: searchQuery } : {};
      const { data } = await api.get('/posts', { params });
      // Drop the response if a newer one has already been issued
      if (requestId !== requestIdRef.current) return;
      setPosts(data.posts);
    } catch (err) {
      console.error('Failed to fetch posts');
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setSearching(false);
      }
    }
  };

  // US-15: Debounced live search — fires 300ms after the user stops typing.
  // The empty-search case (initial mount) loads the default feed.
  useEffect(() => {
    const handle = setTimeout(() => {
      fetchPosts(search.trim());
    }, search ? 300 : 0);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchPosts(search.trim());
  };

  const toggleBookmark = async (postId) => {
    try {
      const { data } = await api.post(`/bookmarks/${postId}`);
      setPosts(posts.map(p => p.id === postId ? { ...p, bookmarked: data.bookmarked } : p));
    } catch (err) {
      console.error('Bookmark failed');
    }
  };

  return (
    <div>
      {/* Header with search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Latest News</h1>
        <form onSubmit={handleSearch} className="flex gap-2 items-center" role="search">
          <div className="relative">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search posts..."
              className="input-field text-sm pr-8"
              aria-label="Search documents"
            />
            {searching && (
              <span
                className="absolute right-2 top-1/2 -translate-y-1/2 animate-spin rounded-full h-4 w-4 border-b-2 border-primary-600"
                aria-label="Searching"
              />
            )}
          </div>
          <button type="submit" className="btn-primary text-sm px-3" aria-label="Search">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </button>
        </form>
      </div>

      {/* Posts feed */}
      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
        </div>
      ) : posts.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-gray-500">No posts yet. Subscribe to channels to see content here.</p>
          <Link to="/channels" className="text-primary-600 font-medium mt-2 inline-block hover:underline">
            Browse Channels
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <article
              key={post.id}
              className={`card ${post.is_announcement ? 'border-l-4 border-l-amber-400 bg-amber-50/40' : ''}`}
              aria-label={`Post: ${post.title}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    {/* Announcement badge */}
                    {post.is_announcement && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                        📢 Announcement
                      </span>
                    )}
                    {/* Targeted-label badge (replaces removed `category`) */}
                    {post.to_label_name && (
                      <span
                        className="inline-block text-xs font-semibold uppercase tracking-wide text-white px-2 py-0.5 rounded"
                        style={{ backgroundColor: post.to_label_color || '#2563eb' }}
                      >
                        → {post.to_label_name}
                      </span>
                    )}
                  </div>
                  <Link to={`/posts/${post.id}`} className="block">
                    <h2 className="text-lg font-semibold text-gray-900 hover:text-primary-600 transition-colors">
                      {post.title}
                    </h2>
                  </Link>
                  <div className="flex items-center gap-3 mt-2 text-sm text-gray-500">
                    <span>{post.author_name}</span>
                    <span>•</span>
                    <span>{post.channel_name}</span>
                    <span>•</span>
                    <time dateTime={post.created_at}>
                      {new Date(post.created_at).toLocaleDateString()}
                    </time>
                  </div>

                  {/* Inline images */}
                  {post.attachments?.filter(a => a.file_type?.startsWith('image/')).map((att) => (
                    <img
                      key={att.id}
                      src={att.file_url}
                      alt={att.title || 'Post image'}
                      className="mt-3 rounded-lg max-h-48 object-cover"
                    />
                  ))}

                  {/* PDF / document links with download */}
                  {post.attachments?.filter(a => a.file_type === 'application/pdf' || a.file_type?.includes('word') || a.file_type?.includes('document')).map((att) => (
                    <div key={att.id} className="mt-2 flex items-center gap-3">
                      <a
                        href={att.file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sm text-primary-600 hover:underline"
                      >
                        📄 {att.title || 'View document'}
                      </a>
                      <a
                        href={att.file_url}
                        download={att.title || 'document'}
                        className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-primary-600 hover:underline"
                        aria-label={`Download ${att.title || 'document'}`}
                      >
                        ⬇️ Download
                      </a>
                    </div>
                  ))}
                </div>

                {/* Bookmark button */}
                <button
                  onClick={() => toggleBookmark(post.id)}
                  className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
                  aria-label={post.bookmarked ? 'Remove bookmark' : 'Bookmark this post'}
                >
                  {post.bookmarked ? '🔖' : '📌'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
