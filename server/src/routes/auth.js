const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { authenticate, highestRole } = require('../middleware/auth');

// Carica i ruoli di un utente (array di string)
async function loadRoles(userId) {
  const r = await db.query(
    `SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1`,
    [userId]
  );
  return r.rows.map((row) => row.name);
}

// Assegna il ruolo 'student' a un nuovo user (idempotente)
async function assignStudentRole(userId) {
  await db.query(
    `INSERT INTO user_roles (user_id, role_id)
     SELECT $1, r.id FROM roles r WHERE r.name = 'student'
     ON CONFLICT DO NOTHING`,
    [userId]
  );
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { email, password, name } = req.body;

    if (!email || !password || !name) {
      return res.status(400).json({ error: 'Email, password, and name are required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Email already registered.' });
    }

    const salt = await bcrypt.genSalt(12);
    const password_hash = await bcrypt.hash(password, salt);

    const result = await db.query(
      `INSERT INTO users (email, password_hash, name)
       VALUES ($1, $2, $3)
       RETURNING id, email, name, university_id, onboarding_complete, created_at`,
      [email, password_hash, name]
    );
    const user = result.rows[0];

    // Default role: student
    await assignStudentRole(user.id);
    const roles = await loadRoles(user.id);
    user.roles = roles;
    user.role = highestRole(roles);

    const token = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.status(201).json({ token, user });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed.' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const result = await db.query(
      `SELECT id, email, password_hash, name, university_id, onboarding_complete
       FROM users WHERE email = $1`,
      [email]
    );
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const roles = await loadRoles(user.id);
    user.roles = roles;
    user.role = highestRole(roles);

    const token = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    const { password_hash, ...userWithoutPassword } = user;
    res.json({ token, user: userWithoutPassword });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed.' });
  }
});

// POST /api/auth/onboarding - Select university
router.post('/onboarding', authenticate, async (req, res) => {
  try {
    const { university_id } = req.body;
    if (!university_id) {
      return res.status(400).json({ error: 'University selection is required.' });
    }

    const uni = await db.query('SELECT id, name FROM universities WHERE id = $1', [university_id]);
    if (uni.rows.length === 0) {
      return res.status(404).json({ error: 'University not found.' });
    }

    const result = await db.query(
      `UPDATE users SET university_id = $1, onboarding_complete = TRUE
       WHERE id = $2
       RETURNING id, email, name, university_id, onboarding_complete`,
      [university_id, req.user.id]
    );

    const user = result.rows[0];
    user.roles = req.user.roles;
    user.role = req.user.role;

    res.json({ user, university: uni.rows[0] });
  } catch (err) {
    console.error('Onboarding error:', err);
    res.status(500).json({ error: 'Onboarding failed.' });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT u.id, u.email, u.name, u.university_id, u.onboarding_complete, u.created_at,
              univ.name AS university_name
       FROM users u
       LEFT JOIN universities univ ON u.university_id = univ.id
       WHERE u.id = $1`,
      [req.user.id]
    );
    const user = result.rows[0];
    user.roles = req.user.roles;
    user.role = req.user.role;
    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch user.' });
  }
});

module.exports = router;
