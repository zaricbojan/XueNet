const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');

// PUT /api/users/profile - Aggiorna profilo (name + university_id)
router.put('/profile', authenticate, async (req, res) => {
  try {
    const { name, university_id } = req.body;

    const updates = [];
    const values = [];
    let paramCount = 0;

    if (name) {
      paramCount++;
      updates.push(`name = $${paramCount}`);
      values.push(name);
    }
    if (university_id) {
      paramCount++;
      updates.push(`university_id = $${paramCount}`);
      values.push(university_id);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update.' });
    }

    paramCount++;
    values.push(req.user.id);

    const result = await db.query(
      `UPDATE users SET ${updates.join(', ')}
       WHERE id = $${paramCount}
       RETURNING id, email, name, university_id`,
      values
    );

    const user = result.rows[0];
    user.roles = req.user.roles;
    user.role  = req.user.role;
    res.json({ user });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// GET /api/users/moderators - Moderatori per la mia università
router.get('/moderators', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT u.id, u.name, u.email
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r       ON r.id      = ur.role_id
       WHERE r.name = 'moderator' AND u.university_id = $1
       ORDER BY u.name`,
      [req.user.university_id]
    );
    res.json({ moderators: result.rows });
  } catch (err) {
    console.error('List moderators error:', err);
    res.status(500).json({ error: 'Failed to fetch moderators.' });
  }
});

module.exports = router;
