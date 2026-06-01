const express = require('express');
const router = express.Router();
const db = require('../config/db');

// GET /api/universities - List/search universities (public, per onboarding)
router.get('/', async (req, res) => {
  try {
    const { search } = req.query;
    let result;

    if (search) {
      result = await db.query(
        'SELECT id, name FROM universities WHERE name ILIKE $1 ORDER BY name LIMIT 20',
        [`%${search}%`]
      );
    } else {
      result = await db.query('SELECT id, name FROM universities ORDER BY name');
    }

    res.json({ universities: result.rows });
  } catch (err) {
    console.error('Universities error:', err);
    res.status(500).json({ error: 'Failed to fetch universities.' });
  }
});

module.exports = router;
