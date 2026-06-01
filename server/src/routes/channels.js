const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { authenticate, authorize, requireOnboarding } = require('../middleware/auth');
const labelsRouter = require('./labels');

// Mount label routes under /api/channels/:channelId/labels
router.use('/:channelId/labels', labelsRouter);

// GET /api/channels - List channels for user's university
router.get('/', authenticate, requireOnboarding, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT c.*,
              (SELECT COUNT(*) FROM subscriptions s WHERE s.channel_id = c.id) AS subscriber_count,
              EXISTS(SELECT 1 FROM subscriptions s WHERE s.channel_id = c.id AND s.user_id = $2) AS is_subscribed
       FROM channels c
       WHERE c.university_id = $1
       ORDER BY c.name`,
      [req.user.university_id, req.user.id]
    );
    res.json({ channels: result.rows });
  } catch (err) {
    console.error('Channels list error:', err);
    res.status(500).json({ error: 'Failed to fetch channels.' });
  }
});

// GET /api/channels/subscribed - Tutti i canali sottoscritti dall'utente
router.get('/subscribed', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT c.*,
              univ.name AS university_name,
              (SELECT COUNT(*) FROM subscriptions s2 WHERE s2.channel_id = c.id) AS subscriber_count,
              TRUE AS is_subscribed,
              (c.university_id <> $2) AS is_other_university
       FROM subscriptions s
       JOIN channels c          ON c.id    = s.channel_id
       LEFT JOIN universities univ ON univ.id = c.university_id
       WHERE s.user_id = $1
       ORDER BY is_other_university ASC, c.name`,
      [req.user.id, req.user.university_id]
    );
    res.json({ channels: result.rows });
  } catch (err) {
    console.error('Subscribed channels error:', err);
    res.status(500).json({ error: 'Failed to fetch subscribed channels.' });
  }
});

// GET /api/channels/:id - Singolo canale + label visibili allo spettatore
router.get('/:id', authenticate, async (req, res) => {
  try {
    const channelResult = await db.query(
      `SELECT c.*,
              EXISTS(SELECT 1 FROM subscriptions s WHERE s.channel_id = c.id AND s.user_id = $2) AS is_subscribed
       FROM channels c WHERE c.id = $1`,
      [req.params.id, req.user.id]
    );
    if (channelResult.rows.length === 0) {
      return res.status(404).json({ error: 'Channel not found.' });
    }

    const labelsResult = await db.query(
      `SELECT l.id, l.name, l.color,
              EXISTS (
                SELECT 1 FROM user_labels ul
                WHERE ul.label_id = l.id AND ul.user_id = $2
              ) AS assigned_to_me
       FROM labels l
       WHERE l.channel_id = $1
       ORDER BY l.name`,
      [req.params.id, req.user.id]
    );

    res.json({
      channel: channelResult.rows[0],
      labels: labelsResult.rows,
    });
  } catch (err) {
    console.error('Channel detail error:', err);
    res.status(500).json({ error: 'Failed to fetch channel.' });
  }
});

// POST /api/channels - Crea canale (Moderator/Admin)
router.post('/', authenticate, authorize('moderator', 'admin'), async (req, res) => {
  try {
    const { name, description } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Channel name is required.' });
    }

    const result = await db.query(
      `INSERT INTO channels (university_id, name, created_by, description)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [req.user.university_id, name, req.user.id, description || null]
    );
    res.status(201).json({ channel: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Channel name already exists for this university.' });
    }
    console.error('Create channel error:', err);
    res.status(500).json({ error: 'Failed to create channel.' });
  }
});

// DELETE /api/channels/:id - Solo creator o admin
router.delete('/:id', authenticate, authorize('moderator', 'admin'), async (req, res) => {
  try {
    const channel = await db.query(
      'SELECT id, created_by FROM channels WHERE id = $1',
      [req.params.id]
    );
    if (channel.rows.length === 0) {
      return res.status(404).json({ error: 'Channel not found.' });
    }
    const ch = channel.rows[0];

    const isAdmin = (req.user.roles || []).includes('admin');
    if (!isAdmin && ch.created_by !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete channels you created.' });
    }

    await db.query('DELETE FROM channels WHERE id = $1', [req.params.id]);
    res.json({ message: 'Channel deleted.' });
  } catch (err) {
    console.error('Delete channel error:', err);
    res.status(500).json({ error: 'Failed to delete channel.' });
  }
});

// POST /api/channels/:id/subscribe - Toggle subscription
router.post('/:id/subscribe', authenticate, async (req, res) => {
  try {
    const channelId = req.params.id;

    const existing = await db.query(
      'SELECT 1 FROM subscriptions WHERE user_id = $1 AND channel_id = $2',
      [req.user.id, channelId]
    );

    if (existing.rows.length > 0) {
      await db.query('DELETE FROM subscriptions WHERE user_id = $1 AND channel_id = $2', [req.user.id, channelId]);
      res.json({ subscribed: false });
    } else {
      await db.query(
        'INSERT INTO subscriptions (user_id, channel_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [req.user.id, channelId]
      );
      res.json({ subscribed: true });
    }
  } catch (err) {
    console.error('Subscribe error:', err);
    res.status(500).json({ error: 'Failed to update subscription.' });
  }
});

module.exports = router;
