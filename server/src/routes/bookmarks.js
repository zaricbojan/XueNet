const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');

// GET /api/bookmarks - Bookmark dell'utente (sia di Post che di Document)
router.get('/', authenticate, async (req, res) => {
  try {
    // Bookmark di Post
    const postBms = await db.query(
      `SELECT 'post'::text AS kind,
              b.created_at AS bookmarked_at,
              p.id, p.title, p.content, p.created_at,
              u.name AS author_name,
              c.name AS channel_name
       FROM bookmarks b
       JOIN posts p     ON p.id = b.post_id
       JOIN users u     ON u.id = p.author_id
       JOIN channels c  ON c.id = p.channel_id
       WHERE b.user_id = $1 AND b.post_id IS NOT NULL
       ORDER BY b.created_at DESC`,
      [req.user.id]
    );

    // Bookmark di Document
    const docBms = await db.query(
      `SELECT 'document'::text AS kind,
              b.created_at AS bookmarked_at,
              d.id, d.title, d.file_url, d.file_type, d.category, d.created_at,
              u.name AS author_name,
              c.name AS channel_name
       FROM bookmarks b
       JOIN documents d ON d.id = b.document_id
       LEFT JOIN users u    ON u.id = d.author_id
       LEFT JOIN channels c ON c.id = d.channel_id
       WHERE b.user_id = $1 AND b.document_id IS NOT NULL
       ORDER BY b.created_at DESC`,
      [req.user.id]
    );

    res.json({
      bookmarks: [...postBms.rows, ...docBms.rows].sort(
        (a, b) => new Date(b.bookmarked_at) - new Date(a.bookmarked_at)
      ),
    });
  } catch (err) {
    console.error('Get bookmarks error:', err);
    res.status(500).json({ error: 'Failed to fetch bookmarks.' });
  }
});

// POST /api/bookmarks/post/:postId - Toggle bookmark su un Post
router.post('/post/:postId', authenticate, async (req, res) => {
  try {
    const { postId } = req.params;
    const existing = await db.query(
      'SELECT 1 FROM bookmarks WHERE user_id = $1 AND post_id = $2',
      [req.user.id, postId]
    );
    if (existing.rows.length > 0) {
      await db.query('DELETE FROM bookmarks WHERE user_id = $1 AND post_id = $2', [req.user.id, postId]);
      res.json({ bookmarked: false });
    } else {
      await db.query('INSERT INTO bookmarks (user_id, post_id) VALUES ($1, $2)', [req.user.id, postId]);
      res.json({ bookmarked: true });
    }
  } catch (err) {
    console.error('Bookmark post error:', err);
    res.status(500).json({ error: 'Failed to update bookmark.' });
  }
});

// POST /api/bookmarks/document/:docId - Toggle bookmark su un Document
router.post('/document/:docId', authenticate, async (req, res) => {
  try {
    const { docId } = req.params;
    const existing = await db.query(
      'SELECT 1 FROM bookmarks WHERE user_id = $1 AND document_id = $2',
      [req.user.id, docId]
    );
    if (existing.rows.length > 0) {
      await db.query('DELETE FROM bookmarks WHERE user_id = $1 AND document_id = $2', [req.user.id, docId]);
      res.json({ bookmarked: false });
    } else {
      await db.query('INSERT INTO bookmarks (user_id, document_id) VALUES ($1, $2)', [req.user.id, docId]);
      res.json({ bookmarked: true });
    }
  } catch (err) {
    console.error('Bookmark document error:', err);
    res.status(500).json({ error: 'Failed to update bookmark.' });
  }
});

// Backward-compat: POST /api/bookmarks/:postId  →  treat as post bookmark
router.post('/:postId', authenticate, async (req, res) => {
  req.url = `/post/${req.params.postId}`;
  router.handle(req, res);
});

module.exports = router;
