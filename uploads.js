/**
 * Upload Routes
 * POST /api/uploads/audio  — upload voice recording, returns URL + transcription
 * POST /api/uploads/photo  — upload complaint photo
 */

const express = require('express');
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const router  = express.Router();

const { protect } = require('../middleware/auth');
const { transcribe, translateToEnglish, classifyComplaint } = require('../services/sttService');

// ── Local storage helper ──────────────────────────────────────────────────
const makeStorage = (subfolder) => multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '..', 'uploads', subfolder);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, `${req.user._id}-${Date.now()}${path.extname(file.originalname)}`);
  },
});

const audioUpload = multer({
  storage: makeStorage('audio'),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = ['audio/webm','audio/mp4','audio/mpeg','audio/ogg','audio/wav'].includes(file.mimetype);
    cb(null, ok);
  },
});

const photoUpload = multer({
  storage: makeStorage('photos'),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = ['image/jpeg','image/png','image/webp'].includes(file.mimetype);
    cb(null, ok);
  },
});

// ── POST /audio ────────────────────────────────────────────────────────────
router.post('/audio', protect, audioUpload.single('audio'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'No audio file provided' });

    const language = req.body.language || 'en';
    const audioUrl = `/uploads/audio/${req.file.filename}`;

    // Transcribe
    const sttResult   = await transcribe(req.file.path, language);
    const translation = await translateToEnglish(sttResult.text, language);
    const classification = await classifyComplaint(translation || sttResult.text);

    res.json({
      success: true,
      audioUrl,
      transcription:  sttResult.text,
      translation,
      provider:       sttResult.provider,
      classification,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /photo ────────────────────────────────────────────────────────────
router.post('/photo', protect, photoUpload.array('photos', 5), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: 'No photos provided' });
    }
    const urls = req.files.map(f => `/uploads/photos/${f.filename}`);
    res.json({ success: true, urls });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
