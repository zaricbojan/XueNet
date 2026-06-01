const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { authenticate, authorize, requireOnboarding } = require('../middleware/auth');
const upload = require('../middleware/upload');

// Subquery riutilizzabile: aggrega i Document allegati a un post via post_attachments
// Restituisce un array json (vuoto se nessun allegato).
const ATTACHMENTS_SUBQUERY = `
  COALESCE(
    (SELECT json_agg(json_build_object(
              'id', d.id,
              'title', d.title,
              'file_url', d.file_url,
              'file_type', d.file_type,
              'category', d.category
            ))
     FROM post_attachments pa
     JOIN documents d ON d.id = pa.document_id
     WHERE pa.post_id = p.id),
    '[]'::json
  ) AS attachments
`;

// GET /api/posts - Feed (filtrato per università utente + sottoscrizioni)
router.get('/', authenticate, requireOnboarding, async (req, res) => {
  try {
    const { page = 1, limit = 20, channel_id, search } = req.query;
    const offset = (page - 1) * limit;

    let query;
    let params;

    if (search) {
      // Full-text scoped ai canali dell'università dell'utente
      query = `
        SELECT p.*,
               u.name AS author_name, u.email AS author_email,
               c.name AS channel_name,
               l.name AS to_label_name, l.color AS to_label_color,
               ${ATTACHMENTS_SUBQUERY}
        FROM posts p
        JOIN users    u ON u.id = p.author_id
        JOIN channels c ON c.id = p.channel_id
        LEFT JOIN labels l ON l.id = p.to_label
        WHERE c.university_id = $1
          AND to_tsvector('english', coalesce(p.title,'') || ' ' || coalesce(p.content,''))
              @@ plainto_tsquery('english', $2)
        ORDER BY p.created_at DESC
        LIMIT $3 OFFSET $4
      `;
      params = [req.user.university_id, search, limit, offset];
    } else if (channel_id) {
      // Filtra su uno specifico canale
      query = `
        SELECT p.*,
               u.name AS author_name, u.email AS author_email,
               c.name AS channel_name,
               l.name AS to_label_name, l.color AS to_label_color,
               ${ATTACHMENTS_SUBQUERY}
        FROM posts p
        JOIN users    u ON u.id = p.author_id
        JOIN channels c ON c.id = p.channel_id
        LEFT JOIN labels l ON l.id = p.to_label
        WHERE p.channel_id = $1
        ORDER BY p.created_at DESC
        LIMIT $2 OFFSET $3
      `;
      params = [channel_id, limit, offset];
    } else {
      // Default: post dai canali sottoscritti, filtrando announcement targeted
      // a label che l'utente NON possiede.
      query = `
        SELECT p.*,
               u.name AS author_name, u.email AS author_email,
               c.name AS channel_name,
               univ.name AS channel_university_name,
               l.name AS to_label_name, l.color AS to_label_color,
               (c.university_id <> $1) AS from_other_university,
               ${ATTACHMENTS_SUBQUERY}
        FROM posts p
        JOIN users     u    ON u.id    = p.author_id
        JOIN channels  c    ON c.id    = p.channel_id
        LEFT JOIN universities univ ON univ.id = c.university_id
        LEFT JOIN labels l ON l.id = p.to_label
        WHERE p.channel_id IN (SELECT channel_id FROM subscriptions WHERE user_id = $2)
          AND (
            -- Post non targeted: visibile a tutti gli iscritti
            p.to_label IS NULL
            OR
            -- L'autore vede sempre i propri post
            p.author_id = $2
            OR
            -- Lo spettatore ha la label targetizzata
            EXISTS (
              SELECT 1 FROM user_labels ul
              WHERE ul.user_id = $2 AND ul.label_id = p.to_label
            )
          )
        ORDER BY p.created_at DESC
        LIMIT $3 OFFSET $4
      `;
      params = [req.user.university_id, req.user.id, limit, offset];
    }

    const result = await db.query(query, params);
    res.json({ posts: result.rows, page: Number(page), limit: Number(limit) });
  } catch (err) {
    console.error('Get posts error:', err);
    res.status(500).json({ error: 'Failed to fetch posts.' });
  }
});

// GET /api/posts/:id - Singolo post
router.get('/:id', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT p.*,
              u.name AS author_name, u.email AS author_email,
              c.name AS channel_name,
              l.name AS to_label_name, l.color AS to_label_color,
              ${ATTACHMENTS_SUBQUERY}
       FROM posts p
       JOIN users    u ON u.id = p.author_id
       JOIN channels c ON c.id = p.channel_id
       LEFT JOIN labels l ON l.id = p.to_label
       WHERE p.id = $1`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found.' });
    }
    res.json({ post: result.rows[0] });
  } catch (err) {
    console.error('Get post error:', err);
    res.status(500).json({ error: 'Failed to fetch post.' });
  }
});

// POST /api/posts - Crea post (Moderator/Admin)
router.post('/', authenticate, authorize('moderator', 'admin'), upload.array('files', 5), async (req, res) => {
  try {
    const { title, content, channel_id, is_announcement, to_label } = req.body;

    if (!title || !channel_id) {
      return res.status(400).json({ error: 'Title and channel are required.' });
    }

    // Verifica canale e (se presente) label coerente
    const channel = await db.query('SELECT id, university_id FROM channels WHERE id = $1', [channel_id]);
    if (channel.rows.length === 0) {
      return res.status(404).json({ error: 'Channel not found.' });
    }

    let toLabelId = null;
    if (to_label) {
      const lbl = await db.query(
        `SELECT id FROM labels WHERE id = $1 AND channel_id = $2`,
        [to_label, channel_id]
      );
      if (lbl.rows.length === 0) {
        return res.status(400).json({ error: 'Label does not belong to this channel.' });
      }
      toLabelId = lbl.rows[0].id;
    }

    // Crea post
    const postResult = await db.query(
      `INSERT INTO posts (title, content, author_id, channel_id, to_label, is_announcement)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [title, content || null, req.user.id, channel_id, toLabelId, !!is_announcement]
    );
    const post = postResult.rows[0];

    // Crea Document per ogni file e lo collega via post_attachments
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        const docRes = await db.query(
          `INSERT INTO documents (title, file_url, file_type, author_id, channel_id, cloudinary_public_id)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id`,
          [file.originalname, file.path, file.mimetype, req.user.id, channel_id, file.filename]
        );
        await db.query(
          `INSERT INTO post_attachments (post_id, document_id) VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [post.id, docRes.rows[0].id]
        );
      }
    }

    res.status(201).json({ post });
  } catch (err) {
    console.error('Create post error:', err);
    res.status(500).json({ error: 'Failed to create post.' });
  }
});

// DELETE /api/posts/:id
router.delete('/:id', authenticate, authorize('moderator', 'admin'), async (req, res) => {
  try {
    // Admin può cancellare qualunque post; moderator solo i propri
    const isAdmin = (req.user.roles || []).includes('admin');
    const result = await db.query(
      `DELETE FROM posts WHERE id = $1 AND ($2::boolean OR author_id = $3) RETURNING id`,
      [req.params.id, isAdmin, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found or unauthorized.' });
    }
    res.json({ message: 'Post deleted.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete post.' });
  }
});

module.exports = router;
