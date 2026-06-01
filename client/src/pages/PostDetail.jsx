import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../utils/api';

export default function PostDetail() {
  const { id } = useParams();
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPost();
  }, [id]);

  const fetchPost = async () => {
    try {
      const { data } = await api.get(`/posts/${id}`);
      setPost(data.post);
    } catch (err) {
      console.error('Failed to fetch post');
    } finally {
      setLoading(false);
    }
  };

  const copyShareLink = () => {
    navigator.clipboard.writeText(`${window.location.origin}/posts/${id}`);
  };

  if (loading) {
    return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div></div>;
  }

  if (!post) {
    return <div className="text-center py-12"><p className="text-gray-500">Post not found.</p><Link to="/" className="text-primary-600 hover:underline mt-2 inline-block">Back to feed</Link></div>;
  }

  return (
    <article className="max-w-3xl mx-auto">
      <Link to="/" className="text-sm text-primary-600 hover:underline mb-4 inline-block">← Back to feed</Link>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sm:p-8">
        {/* Targeted label (replaces removed `category` field) */}
        {post.to_label_name && (
          <span
            className="inline-block text-xs font-semibold uppercase tracking-wide text-white px-2 py-0.5 rounded mb-3"
            style={{ backgroundColor: post.to_label_color || '#2563eb' }}
          >
            → {post.to_label_name}
          </span>
        )}
        {post.is_announcement && (
          <span className="inline-block ml-2 text-xs font-bold uppercase tracking-wide text-amber-800 bg-amber-100 px-2 py-0.5 rounded mb-3">
            📢 Announcement
          </span>
        )}

        {/* Title */}
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-4">{post.title}</h1>

        {/* Meta */}
        <div className="flex items-center gap-4 mb-6 pb-4 border-b border-gray-100">
          <div>
            <p className="font-medium text-gray-900">{post.author_name}</p>
            <p className="text-sm text-gray-500">
              {post.channel_name} • {new Date(post.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          </div>
          {post.author_email && (
            <a href={`mailto:${post.author_email}`} className="ml-auto btn-secondary text-sm">
              Contact
            </a>
          )}
        </div>

        {/* Content */}
        <div className="prose prose-gray max-w-none mb-6">
          {post.content?.split('\n').map((paragraph, i) => (
            <p key={i} className="text-gray-700 leading-relaxed mb-3">{paragraph}</p>
          ))}
        </div>

        {/* Attachments */}
        {post.attachments && post.attachments.length > 0 && (
          <div className="border-t border-gray-100 pt-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Attachments</h3>
            <div className="space-y-2">
              {post.attachments.map((att) => (
                <div key={att.id}>
                  {att.file_type?.startsWith('image/') ? (
                    <div className="space-y-2">
                      <img src={att.file_url} alt={att.title} className="rounded-lg max-w-full" />
                      <a
                        href={att.file_url}
                        download={att.title || 'image'}
                        className="inline-flex items-center gap-1 text-sm text-primary-600 hover:underline"
                      >
                        ⬇️ Download image
                      </a>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
                      <a
                        href={att.file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 flex-1"
                      >
                        <span className="text-lg">📄</span>
                        <span className="text-sm font-medium text-gray-700">{att.title || 'View file'}</span>
                      </a>
                      <a
                        href={att.file_url}
                        download={att.title || 'document'}
                        className="text-sm text-primary-600 hover:underline font-medium"
                        aria-label={`Download ${att.title || 'document'}`}
                      >
                        ⬇️ Download
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Share */}
        <div className="border-t border-gray-100 pt-4 mt-6">
          <button onClick={copyShareLink} className="text-sm text-primary-600 hover:underline flex items-center gap-1">
            🔗 Copy shareable link
          </button>
        </div>
      </div>
    </article>
  );
}
