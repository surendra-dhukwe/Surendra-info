require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const sanitizeHtml = require('sanitize-html');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.includes('replace_this')) {
  console.warn('WARNING: Set a strong JWT_SECRET in .env before production use.');
}
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
// Vercel serves files in /public from its CDN. Keep Express static for local use only.
if (!process.env.VERCEL) {
  app.use(express.static(path.join(__dirname, 'public')));
  app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
}

const profileSchema = new mongoose.Schema({
  name: { type: String, default: '' },
  role: { type: String, default: '' },
  tagline: { type: String, default: '' },
  about: { type: String, default: '' },
  phone: { type: String, default: '' },
  whatsapp: { type: String, default: '' },
  email: { type: String, default: '' },
  github: { type: String, default: '' },
  location: { type: String, default: '' },
  photo: { type: String, default: '' },
  websitePhoto: { type: String, default: '' },
  websiteUrl: { type: String, default: '' },
  websiteCaption: { type: String, default: '' },
  skills: [{ type: String }],
  experience: [{ title: String, company: String, period: String, description: String }],
  education: [{ degree: String, institute: String, year: String, details: String }],
  projects: [{ title: String, description: String, url: String, image: String }],
  updatedAt: { type: Date, default: Date.now }
}, { timestamps: true });

const Profile = mongoose.model('Profile', profileSchema);

let mongoPromise = null;
async function ensureMongo() {
  if (!process.env.MONGODB_URI) return false;
  if (mongoose.connection.readyState === 1) return true;
  if (!mongoPromise) {
    mongoPromise = mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 })
      .then(() => true)
      .catch((err) => { mongoPromise = null; console.error('MongoDB connection failed:', err.message); return false; });
  }
  return mongoPromise;
}
function emptyProfile() {
  return { name:'', role:'', tagline:'', about:'', phone:'', whatsapp:'', email:'', github:'', location:'', photo:'', websitePhoto:'', websiteUrl:'', websiteCaption:'', skills:[], experience:[], education:[], projects:[] };
}

function cleanRichText(value='') {
  return sanitizeHtml(String(value), {
    allowedTags: ['b','strong','i','em','u','p','br','ul','ol','li','a'],
    allowedAttributes: { a: ['href','target','rel'] },
    allowedSchemes: ['http','https','mailto'],
    transformTags: { 'a': sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer' }) }
  });
}
function auth(req, res, next) {
  const token = req.cookies.admin_token;
  if (!token) return res.status(401).json({ error: 'Please sign in again.' });
  try {
    const data = jwt.verify(token, JWT_SECRET);
    if (data.role !== 'admin') throw new Error('Invalid role');
    next();
  } catch {
    res.clearCookie('admin_token');
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait 15 minutes.' } });

app.get('/api/profile', async (req, res) => {
  try {
    // Homepage can load before MongoDB has been configured.
    if (!(await ensureMongo())) return res.json(emptyProfile());
    let profile = await Profile.findOne();
    if (!profile) profile = await Profile.create({});
    res.json(profile);
  } catch (e) { console.error(e); res.json(emptyProfile()); }
});

app.post('/api/login', loginLimiter, async (req, res) => {
  try {
    if (!process.env.ADMIN_PASSWORD || !JWT_SECRET) return res.status(503).json({ error: 'Editor login is not configured yet.' });
    const password = String(req.body.password || '');
    const configured = process.env.ADMIN_PASSWORD || '';
    if (!configured || !password || !crypto.timingSafeEqual(
      Buffer.from(password.padEnd(Math.max(password.length, configured.length))),
      Buffer.from(configured.padEnd(Math.max(password.length, configured.length)))
    ) || password.length !== configured.length) {
      return res.status(401).json({ error: 'Incorrect password.' });
    }
    const token = jwt.sign({ role: 'admin' }, JWT_SECRET, { expiresIn: '2h' });
    res.cookie('admin_token', token, {
      httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production',
      maxAge: 2 * 60 * 60 * 1000
    });
    res.json({ ok: true });
  } catch { res.status(500).json({ error: 'Login failed.' }); }
});
app.post('/api/logout', (req, res) => {
  res.clearCookie('admin_token');
  res.json({ ok: true });
});
app.get('/api/auth', auth, (req, res) => res.json({ ok: true }));

const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, uploadDir),
  filename: (_, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(5).toString('hex')}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPG, PNG, WEBP or GIF images are allowed.'));
  }
});

app.post('/api/upload', auth, upload.single('image'), (req, res) => {
  if (process.env.VERCEL) return res.status(503).json({ error: 'Cloud image storage will be enabled after setup.' });
  if (!req.file) return res.status(400).json({ error: 'Choose an image first.' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

app.put('/api/profile', auth, async (req, res) => {
  try {
    if (!(await ensureMongo())) return res.status(503).json({ error: 'MongoDB is not configured yet. Homepage is live; connect MongoDB to save edits.' });
    const b = req.body || {};
    const profile = await Profile.findOne() || new Profile();
    const textFields = ['name','role','tagline','phone','whatsapp','email','github','location','photo','websitePhoto','websiteUrl','websiteCaption'];
    textFields.forEach(k => { if (typeof b[k] === 'string') profile[k] = b[k].trim().slice(0, 2000); });
    if (typeof b.about === 'string') profile.about = cleanRichText(b.about);
    if (Array.isArray(b.skills)) profile.skills = b.skills.filter(x => typeof x === 'string').slice(0, 40).map(x => x.slice(0,80));
    if (Array.isArray(b.experience)) profile.experience = b.experience.slice(0,30).map(x => ({
      title: String(x.title||'').slice(0,150), company: String(x.company||'').slice(0,150),
      period: String(x.period||'').slice(0,100), description: cleanRichText(x.description||'')
    }));
    if (Array.isArray(b.education)) profile.education = b.education.slice(0,20).map(x => ({
      degree: String(x.degree||'').slice(0,150), institute: String(x.institute||'').slice(0,200),
      year: String(x.year||'').slice(0,80), details: cleanRichText(x.details||'')
    }));
    if (Array.isArray(b.projects)) profile.projects = b.projects.slice(0,30).map(x => ({
      title: String(x.title||'').slice(0,150), description: cleanRichText(x.description||''),
      url: String(x.url||'').slice(0,1000), image: String(x.image||'').slice(0,1000)
    }));
    profile.updatedAt = new Date();
    await profile.save();
    res.json({ ok: true, profile });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Could not save portfolio.' });
  }
});

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError || err.message?.includes('images')) {
    return res.status(400).json({ error: err.message });
  }
  next(err);
});
// Vercel detects this exported Express app as a serverless function.
// Do not connect to MongoDB or call app.listen() during Vercel startup.
if (!process.env.VERCEL) {
  app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
  app.listen(PORT, () => console.log(`Portfolio running at http://localhost:${PORT}`));
}

module.exports = app;
