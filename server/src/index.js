const express = require('express');
const cors = require('cors');
require('dotenv').config();

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const postRoutes = require('./routes/posts');
const channelRoutes = require('./routes/channels');
const bookmarkRoutes = require('./routes/bookmarks');
const adminRoutes = require('./routes/admin');
const universityRoutes = require('./routes/universities');

const app = express();

// WICHTIG: Port auf 5001 fixieren, passend zu deiner vite.config.js Proxy-Einstellung!
const PORT = process.env.PORT || 5001; 

// Middleware
// Erweterte CORS-Konfiguration, die Ngrok-Tunnel explizit erlaubt und Header durchlässt
app.use(cors({
  origin: true, // Erlaubt dynamisch die anfragende Herkunft (wichtig für Ngrok am Handy/Laptop)
  credentials: true, // Erlaubt Auth-Header und Cookies über den Tunnel
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/channels', channelRoutes);
app.use('/api/bookmarks', bookmarkRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/universities', universityRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack || err);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'File too large.' });
  }
  if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({ error: 'Too many files or unexpected field.' });
  }
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
  });
});

app.listen(PORT, () => {
  console.log(`XueNet server running on port ${PORT}`);
});

module.exports = app;