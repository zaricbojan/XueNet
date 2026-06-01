const jwt = require('jsonwebtoken');
const db = require('../config/db');

// Verify JWT token + carica utente con i ruoli (da user_roles + roles)
const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Access denied. No token provided.' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const result = await db.query(
      `SELECT u.id, u.email, u.name, u.university_id, u.onboarding_complete,
              COALESCE(
                array_agg(r.name) FILTER (WHERE r.name IS NOT NULL),
                ARRAY[]::text[]
              ) AS roles
       FROM users u
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r       ON r.id      = ur.role_id
       WHERE u.id = $1
       GROUP BY u.id`,
      [decoded.userId]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid token. User not found.' });
    }

    const user = result.rows[0];
    // "Ruolo principale": il più alto fra quelli posseduti.
    user.role = highestRole(user.roles);
    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired.' });
    }
    return res.status(401).json({ error: 'Invalid token.' });
  }
};

// Restituisce il ruolo gerarchicamente più alto fra quelli posseduti
function highestRole(roles) {
  if (!roles || roles.length === 0) return null;
  if (roles.includes('admin'))     return 'admin';
  if (roles.includes('moderator')) return 'moderator';
  if (roles.includes('student'))   return 'student';
  return roles[0];
}

// RBAC: passa se l'utente possiede ALMENO uno dei ruoli richiesti
const authorize = (...allowed) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const userRoles = req.user.roles || [];
    const ok = allowed.some((r) => userRoles.includes(r));
    if (!ok) {
      return res.status(403).json({ error: 'Insufficient permissions.' });
    }
    next();
  };
};

// Require onboarding complete
const requireOnboarding = (req, res, next) => {
  if (!req.user.onboarding_complete) {
    return res.status(403).json({
      error: 'Please complete onboarding first.',
      code: 'ONBOARDING_REQUIRED',
    });
  }
  next();
};

module.exports = { authenticate, authorize, requireOnboarding, highestRole };
