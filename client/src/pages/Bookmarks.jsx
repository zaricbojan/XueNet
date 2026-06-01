import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../utils/api';

export default function Bookmarks() {
  const [bookmarks, setBookmarks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchBookmarks();
  }, []);

  const fetchBookmarks = async () => {
    try {
      const { data } = await api.get('/bookmarks');
      setBookmarks(data.bookmarks);
    } catch (err) {
      console.error('Failed to fetch bookmarks');
    } finally {
      setLoading(false);
    }
  };

  // Il backend supporta sia /bookmarks/post/:id che /bookmarks/document/:id
  const removeBookmark = async (item) => {
    try {
      const url = item.kind === 'document'
        ? `/bookmarks/document/${item.id}`
        : `/bookmarks/post/${item.id}`;
      await api.post(url);
      setBookmarks((prev) => prev.filter(
        (b) => !(b.kind === item.kind && b.id === item.id)
      ));
    } catch (err) {
      console.error('Failed to remove bookmark');
    }
  };

  if (loading) {
    return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div></div>;
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">My Bookmarks</h1>

      {bookmarks.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-gray-500">You haven't bookmarked anything yet.</p>
          <Link to="/" className="text-primary-600 font-medium mt-2 inline-block hover:underline">Browse the feed</Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookmarks.map((item) => (
            <article key={`${item.kind}-${item.id}`} className="card flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <span className={`inline-block text-xs font-semibold uppercase tracking-wide px-2 py-0.5 rounded mb-2 ${
                  item.kind === 'document'
                    ? 'text-purple-700 bg-purple-50'
                    : 'text-primary-700 bg-primary-50'
                }`}>
                  {item.kind === 'document' ? '📄 Document' : '📝 Post'}
                </span>
                {item.kind === 'document' ? (
                  <a href={item.file_url} target="_blank" rel="noopener noreferrer">
                    <h3 className="font-semibold text-gray-900 hover:text-primary-600 transition-colors">
                      {item.title || 'Untitled document'}
                    </h3>
                  </a>
                ) : (
                  <Link to={`/posts/${item.id}`}>
                    <h3 className="font-semibold text-gray-900 hover:text-primary-600 transition-colors">{item.title}</h3>
                  </Link>
                )}
                <p className="text-sm text-gray-500 mt-1">
                  {item.author_name && <>{item.author_name} • </>}
                  {item.channel_name && <>{item.channel_name} • </>}
                  Saved {new Date(item.bookmarked_at).toLocaleDateString()}
                </p>
              </div>
              <button
                onClick={() => removeBookmark(item)}
                className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                aria-label="Remove bookmark"
              >
                ✕
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
