require('dotenv').config();

const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');

const app = express();

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET is missing from .env');
}

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10
});

app.use(express.json({ limit: '50kb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, '..', 'frontend')));

const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function setSession(res, user) {
  const token = jwt.sign({ id: user.id, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
  res.cookie('token', token, {
    httpOnly: true, sameSite: 'lax',
    
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

function auth(req, res, next) {
  try { req.user = jwt.verify(req.cookies.token, JWT_SECRET); next(); }
  catch { res.status(401).json({ error: 'Please log in to continue.' }); }
}

app.post('/api/signup', async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (name.length < 2) return res.status(400).json({ error: 'Enter your name (at least 2 characters).' });
  if (!emailRe.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  try {
    const hash = await bcrypt.hash(password, 12);
    const [r] = await pool.execute('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)', [name, email, hash]);
    setSession(res, { id: r.insertId, name });
    res.status(201).json({ id: r.insertId, name, email });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'That email already has an account. Try logging in.' });
    console.error(e); res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

app.post('/api/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  try {
    const [rows] = await pool.execute('SELECT id, name, email, password_hash FROM users WHERE email = ?', [email]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash)))
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    setSession(res, user);
    res.json({ id: user.id, name: user.name, email: user.email });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Something went wrong. Please try again.' }); }
});

app.post('/api/logout', (_req, res) => { res.clearCookie('token'); res.json({ ok: true }); });

app.get('/api/me', auth, async (req, res) => {
  const [rows] = await pool.execute('SELECT id, name, email, created_at FROM users WHERE id = ?', [req.user.id]);
  if (!rows[0]) return res.status(401).json({ error: 'Account not found.' });
  res.json(rows[0]);
});

app.get('/api/notes', auth, async (req, res) => {
  const [rows] = await pool.execute('SELECT id, title, body, created_at FROM notes WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
  res.json(rows);
});

app.post('/api/notes', auth, async (req, res) => {
  const title = String(req.body.title || '').trim();
  const body = String(req.body.body || '').trim();
  if (!title) return res.status(400).json({ error: 'Give your note a title.' });
  if (title.length > 120) return res.status(400).json({ error: 'Title must be 120 characters or fewer.' });
  const [r] = await pool.execute('INSERT INTO notes (user_id, title, body) VALUES (?, ?, ?)', [req.user.id, title, body]);
  res.status(201).json({ id: r.insertId, title, body });
});

app.delete('/api/notes/:id', auth, async (req, res) => {
  const [r] = await pool.execute('DELETE FROM notes WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!r.affectedRows) return res.status(404).json({ error: 'Note not found.' });
  res.json({ ok: true });
});

app.use((_req, res) => res.status(404).sendFile(path.join(__dirname, '..', 'frontend', 'index.html')));

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`Tidepool running on port ${port}`));
