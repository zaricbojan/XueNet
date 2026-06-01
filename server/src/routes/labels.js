const express = require('express');
const router = express.Router({ mergeParams: true });
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

// Helper: solo il creator del canale (moderator) o un admin può gestire le label
async function getChannelIfManageable(channelId, user) {
  const r = await db.query(
    'SELECT id, created_by, university_id FROM channels WHERE id = $1',
    [channelId]
  );
  if (r.rows.length === 0) return null;
  const channel = r.rows[0];
  const roles = user.roles || [];
  if (roles.includes('admin')) return channel;
  if (roles.includes('moderator') && channel.created_by === user.id) return channel;
  return null;
}

// GET /api/channels/:channelId/labels
router.get('/', authenticate, async (req, res) => {
  try {
    const { channelId } = req.params;
    const result = await db.query(
      `SELECT l.*,
              (SELECT COUNT(*) FROM user_labels ul WHERE ul.label_id = l.id) AS subscriber_count
       FROM labels l
       WHERE l.channel_id = $1
       ORDER BY l.name`,
      [channelId]
    );
    res.json({ labels: result.rows });
  } catch (err) {
    console.error('List labels error:', err);
    res.status(500).json({ error: 'Failed to fetch labels.' });
  }
});

// POST /api/channels/:channelId/labels  (moderator/admin)
router.post('/', authenticate, authorize('moderator', 'admin'), async (req, res) => {
  try {
    const { channelId } = req.params;
    const { name, color } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Label name is required.' });
    }
    const channel = await getChannelIfManageable(channelId, req.user);
    if (!channel) {
      return res.status(403).json({ error: 'Only this channel\'s moderator can manage its labels.' });
    }

    const result = await db.query(
      `INSERT INTO labels (channel_id, name, color)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [channelId, name.trim(), color || null]
    );
    res.status(201).json({ label: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A label with this name already exists.' });
    }
    console.error('Create label error:', err);
    res.status(500).json({ error: 'Failed to create label.' });
  }
});

// DELETE /api/channels/:channelId/labels/:labelId
router.delete('/:labelId', authenticate, authorize('moderator', 'admin'), async (req, res) => {
  try {
    const { channelId, labelId } = req.params;
    const channel = await getChannelIfManageable(channelId, req.user);
    if (!channel) {
      return res.status(403).json({ error: 'Only this channel\'s moderator can manage its labels.' });
    }
    const result = await db.query(
      'DELETE FROM labels WHERE id = $1 AND channel_id = $2 RETURNING id',
      [labelId, channelId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Label not found.' });
    }
    res.json({ message: 'Label deleted.' });
  } catch (err) {
    console.error('Delete label error:', err);
    res.status(500).json({ error: 'Failed to delete label.' });
  }
});

// GET /api/channels/:channelId/labels/subscribers/list  (moderator/admin)
router.get('/subscribers/list', authenticate, authorize('moderator', 'admin'), async (req, res) => {
  try {
    const { channelId } = req.params;
    const channel = await getChannelIfManageable(channelId, req.user);
    if (!channel) {
      return res.status(403).json({ error: 'Only this channel\'s moderator can manage subscribers.' });
    }
    const result = await db.query(
      `SELECT u.id, u.name, u.email,
              COALESCE(
                json_agg(json_build_object('id', l.id, 'name', l.name, 'color', l.color))
                FILTER (WHERE l.id IS NOT NULL),
                '[]'::json
              ) AS labels
       FROM subscriptions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN user_labels ul ON ul.user_id = u.id AND ul.channel_id = s.channel_id
       LEFT JOIN labels l       ON l.id      = ul.label_id
       WHERE s.channel_id = $1
       GROUP BY u.id, u.name, u.email
       ORDER BY u.name`,
      [channelId]
    );
    res.json({ subscribers: result.rows });
  } catch (err) {
    console.error('List subscribers error:', err);
    res.status(500).json({ error: 'Failed to fetch subscribers.' });
  }
});

// POST /api/channels/:channelId/labels/subscribers/:userId/assign
router.post('/subscribers/:userId/assign', authenticate, authorize('moderator', 'admin'), async (req, res) => {
  try {
    const { channelId, userId } = req.params;
    const { label_id } = req.body;
    if (!label_id) {
      return res.status(400).json({ error: 'label_id is required.' });
    }
    const channel = await getChannelIfManageable(channelId, req.user);
    if (!channel) {
      return res.status(403).json({ error: 'Only this channel\'s moderator can assign labels.' });
    }

    const label = await db.query(
      'SELECT id FROM labels WHERE id = $1 AND channel_id = $2',
      [label_id, channelId]
    );
    if (label.rows.length === 0) {
      return res.status(404).json({ error: 'Label does not belong to this channel.' });
    }

    const sub = await db.query(
      'SELECT 1 FROM subscriptions WHERE user_id = $1 AND channel_id = $2',
      [userId, channelId]
    );
    if (sub.rows.length === 0) {
      return res.status(404).json({ error: 'User is not a subscriber of this channel.' });
    }

    await db.query(
      `INSERT INTO user_labels (user_id, channel_id, label_id, assigned_by)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, label_id) DO NOTHING`,
      [userId, channelId, label_id, req.user.id]
    );
    res.status(201).json({ message: 'Label assigned.' });
  } catch (err) {
    console.error('Assign label error:', err);
    res.status(500).json({ error: 'Failed to assign label.' });
  }
});

// DELETE /api/channels/:channelId/labels/subscribers/:userId/labels/:labelId
router.delete('/subscribers/:userId/labels/:labelId', authenticate, authorize('moderator', 'admin'), async (req, res) => {
  try {
    const { channelId, userId, labelId } = req.params;
    const channel = await getChannelIfManageable(channelId, req.user);
    if (!channel) {
      return res.status(403).json({ error: 'Only this channel\'s moderator can remove labels.' });
    }
    await db.query(
      'DELETE FROM user_labels WHERE user_id = $1 AND channel_id = $2 AND label_id = $3',
      [userId, channelId, labelId]
    );
    res.json({ message: 'Label removed.' });
  } catch (err) {
    console.error('Remove label error:', err);
    res.status(500).json({ error: 'Failed to remove label.' });
  }
});

module.exports = router;
