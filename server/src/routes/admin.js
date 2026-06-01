const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

// Helper: id del ruolo da nome
async function getRoleId(name) {
  const r = await db.query('SELECT id FROM roles WHERE name = $1', [name]);
  return r.rows[0]?.id || null;
}

// GET /api/admin/moderator-requests - Richieste pending
router.get('/moderator-requests', authenticate, authorize('admin'), async (req, res) => {
  try {
    const result = await db.query(
      `SELECT mr.id, mr.user_id, mr.status, mr.created_at, mr.reviewed_by,
              u.name, u.email
       FROM moderator_requests mr
       JOIN users u ON u.id = mr.user_id
       WHERE mr.status = 'pending'
       ORDER BY mr.created_at ASC`
    );
    res.json({ requests: result.rows });
  } catch (err) {
    console.error('List moderator requests error:', err);
    res.status(500).json({ error: 'Failed to fetch requests.' });
  }
});

// PUT /api/admin/moderator-requests/:id - Approve/Reject
router.put('/moderator-requests/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { status } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Status must be approved or rejected.' });
    }

    const request = await db.query(
      `UPDATE moderator_requests
         SET status = $1, reviewed_by = $2
       WHERE id = $3
       RETURNING *`,
      [status, req.user.id, req.params.id]
    );
    if (request.rows.length === 0) {
      return res.status(404).json({ error: 'Request not found.' });
    }

    if (status === 'approved') {
      const modRoleId = await getRoleId('moderator');
      await db.query(
        `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [request.rows[0].user_id, modRoleId]
      );
    }

    res.json({ request: request.rows[0] });
  } catch (err) {
    console.error('Decide moderator request error:', err);
    res.status(500).json({ error: 'Failed to process request.' });
  }
});

// POST /api/admin/request-moderator - Studente richiede ruolo mod
router.post('/request-moderator', authenticate, authorize('student'), async (req, res) => {
  try {
    const existing = await db.query(
      "SELECT id FROM moderator_requests WHERE user_id = $1 AND status = 'pending'",
      [req.user.id]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'You already have a pending request.' });
    }

    const result = await db.query(
      'INSERT INTO moderator_requests (user_id) VALUES ($1) RETURNING *',
      [req.user.id]
    );
    res.status(201).json({ request: result.rows[0] });
  } catch (err) {
    console.error('Request moderator error:', err);
    res.status(500).json({ error: 'Failed to submit request.' });
  }
});

// GET /api/admin/moderators - Tutti i moderatori
router.get('/moderators', authenticate, authorize('admin'), async (req, res) => {
  try {
    const result = await db.query(
      `SELECT u.id, u.name, u.email, u.created_at,
              univ.name AS university_name
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r       ON r.id      = ur.role_id
       LEFT JOIN universities univ ON univ.id = u.university_id
       WHERE r.name = 'moderator'
       ORDER BY u.name`
    );
    res.json({ moderators: result.rows });
  } catch (err) {
    console.error('List moderators error:', err);
    res.status(500).json({ error: 'Failed to fetch moderators.' });
  }
});

// GET /api/admin/users/search?q=...
router.get('/users/search', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) {
      return res.json({ users: [] });
    }
    // Esclude utenti che hanno il ruolo 'admin'
    const result = await db.query(
      `SELECT u.id, u.name, u.email,
              COALESCE(
                array_agg(r.name) FILTER (WHERE r.name IS NOT NULL),
                ARRAY[]::text[]
              ) AS roles
       FROM users u
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r       ON r.id      = ur.role_id
       WHERE (u.email ILIKE $1 OR u.name ILIKE $1)
       GROUP BY u.id
       HAVING NOT 'admin' = ANY (
         COALESCE(array_agg(r.name) FILTER (WHERE r.name IS NOT NULL), ARRAY[]::text[])
       )
       ORDER BY u.name
       LIMIT 20`,
      [`%${q}%`]
    );
    res.json({ users: result.rows });
  } catch (err) {
    console.error('User search error:', err);
    res.status(500).json({ error: 'Failed to search users.' });
  }
});

// POST /api/admin/moderators/:userId - Promuovi a moderator
router.post('/moderators/:userId', authenticate, authorize('admin'), async (req, res) => {
  try {
    const userId = req.params.userId;

    // Verifica esista e non sia admin
    const isAdmin = await db.query(
      `SELECT 1 FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id = $1 AND r.name = 'admin'`,
      [userId]
    );
    if (isAdmin.rows.length > 0) {
      return res.status(400).json({ error: 'Cannot change role of an admin.' });
    }

    const exists = await db.query('SELECT 1 FROM users WHERE id = $1', [userId]);
    if (exists.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const modRoleId = await getRoleId('moderator');
    await db.query(
      `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [userId, modRoleId]
    );
    res.json({ message: 'User promoted to moderator.' });
  } catch (err) {
    console.error('Promote moderator error:', err);
    res.status(500).json({ error: 'Failed to promote user.' });
  }
});

// DELETE /api/admin/moderators/:userId - Demote (rimuovi ruolo moderator)
router.delete('/moderators/:userId', authenticate, authorize('admin'), async (req, res) => {
  try {
    const userId = req.params.userId;
    const modRoleId = await getRoleId('moderator');

    const result = await db.query(
      'DELETE FROM user_roles WHERE user_id = $1 AND role_id = $2 RETURNING user_id',
      [userId, modRoleId]
    );
    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'User is not a moderator.' });
    }
    res.json({ message: 'Moderator demoted.' });
  } catch (err) {
    console.error('Demote moderator error:', err);
    res.status(500).json({ error: 'Failed to demote moderator.' });
  }
});

module.exports = router;
