/**
 * Complaint Routes
 * POST   /api/complaints            — file new complaint (text or voice)
 * GET    /api/complaints            — list (citizen = own, officer/admin = all)
 * GET    /api/complaints/:id        — get single
 * PATCH  /api/complaints/:id/status — officer: update status
 * POST   /api/complaints/:id/upvote — upvote
 * GET    /api/complaints/track/:ticketId — public ticket tracker
 */

const express  = require('express');
const multer   = require('multer');
const path     = require('path');
const fs       = require('fs');
const { body, query } = require('express-validator');
const router   = express.Router();

const Complaint = require('../models/Complaint');
const User      = require('../models/User');
const { protect, authorize }   = require('../middleware/auth');
const { validate }             = require('../middleware/validate');
const { transcribe, translateToEnglish, classifyComplaint } = require('../services/sttService');
const { notifyComplaintUpdate } = require('../services/notificationService');

// ── Multer: local storage for audio ──────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '..', 'uploads', 'audio');
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, `${req.user._id}-${Date.now()}${path.extname(file.originalname)}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
  fileFilter: (req, file, cb) => {
    const allowed = ['audio/webm','audio/mp4','audio/mpeg','audio/ogg','audio/wav'];
    cb(null, allowed.includes(file.mimetype));
  },
});

// ── POST / — File Complaint ────────────────────────────────────────────────
router.post('/', protect, upload.single('audio'), async (req, res) => {
  try {
    const {
      description, language = 'en', title,
      latitude, longitude, address, district, pincode,
      isAnonymous,
    } = req.body;

    if (!description && !req.file) {
      return res.status(400).json({ success: false, message: 'Provide description or audio recording' });
    }

    let finalDescription = description || '';
    let transcription     = '';
    let translatedText    = '';
    let audioUrl          = '';
    let classification    = { category: 'other', priority: 'medium', department: 'General', tags: [] };

    // ── Handle audio transcription ────────────────────────────────────────
    if (req.file) {
      audioUrl = `/uploads/audio/${req.file.filename}`;
      const sttResult = await transcribe(req.file.path, language);
      transcription   = sttResult.text;
      finalDescription = transcription || finalDescription;
    }

    // ── Translate & classify ──────────────────────────────────────────────
    if (finalDescription) {
      translatedText = await translateToEnglish(finalDescription, language);
      classification = await classifyComplaint(translatedText || finalDescription);
    }

    // ── Build location ────────────────────────────────────────────────────
    const locationData = { address, district, pincode, state: 'Tamil Nadu' };
    if (latitude && longitude) {
      locationData.coordinates = {
        type: 'Point',
        coordinates: [parseFloat(longitude), parseFloat(latitude)],
      };
    }

    const complaint = await Complaint.create({
      userId:      req.user._id,
      isAnonymous: isAnonymous === 'true',
      title:       title || finalDescription.slice(0, 80),
      description: finalDescription,
      language,
      transcription,
      translatedText,
      audioUrl,
      location:    locationData,
      ...classification,
    });

    // Increment user counter
    await User.findByIdAndUpdate(req.user._id, { $inc: { totalComplaints: 1 } });

    res.status(201).json({
      success: true,
      message: 'Complaint filed successfully',
      complaint: {
        id:       complaint._id,
        ticketId: complaint.ticketId,
        status:   complaint.status,
        category: complaint.category,
        priority: complaint.priority,
        department: complaint.department,
        slaDeadline: complaint.slaDeadline,
        transcription,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET / — List Complaints ────────────────────────────────────────────────
router.get('/', protect, async (req, res) => {
  try {
    const { status, category, page = 1, limit = 10, sort = '-createdAt' } = req.query;

    const filter = {};
    if (req.user.role === 'citizen') filter.userId = req.user._id;
    if (status)   filter.status   = status;
    if (category) filter.category = category;

    const skip  = (parseInt(page) - 1) * parseInt(limit);
    const [complaints, total] = await Promise.all([
      Complaint.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .populate('userId', 'name mobile')
        .populate('assignedTo', 'name mobile'),
      Complaint.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: complaints,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / parseInt(limit)),
        limit: parseInt(limit),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /track/:ticketId — Public ticket tracker ──────────────────────────
router.get('/track/:ticketId', async (req, res) => {
  try {
    const complaint = await Complaint.findOne({ ticketId: req.params.ticketId })
      .select('ticketId status category priority department statusHistory slaDeadline createdAt resolvedAt');

    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Ticket not found' });
    }
    res.json({ success: true, data: complaint });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /:id ───────────────────────────────────────────────────────────────
router.get('/:id', protect, async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id)
      .populate('userId', 'name mobile')
      .populate('assignedTo', 'name mobile');

    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found' });

    // Citizens can only see their own
    if (req.user.role === 'citizen' && complaint.userId._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    complaint.viewCount += 1;
    await complaint.save();

    res.json({ success: true, data: complaint });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── PATCH /:id/status — Officer/Admin update status ───────────────────────
router.patch('/:id/status', protect, authorize('officer', 'admin'),
  [
    body('status').isIn(['assigned','in_review','in_progress','resolved','rejected','closed']),
    body('note').optional().isString(),
  ],
  validate,
  async (req, res) => {
    try {
      const { status, note, resolutionNote } = req.body;
      const complaint = await Complaint.findById(req.params.id).populate('userId');

      if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found' });

      complaint.status = status;
      complaint.statusHistory.push({ status, note, updatedBy: req.user._id });
      if (status === 'resolved') {
        complaint.resolvedAt    = new Date();
        complaint.resolutionNote = resolutionNote;
        await User.findByIdAndUpdate(complaint.userId._id, { $inc: { resolvedComplaints: 1 } });
      }
      if (status === 'assigned' && !complaint.assignedTo) {
        complaint.assignedTo = req.user._id;
        complaint.assignedAt = new Date();
      }
      await complaint.save();

      // Notify citizen
      if (complaint.userId) {
        await notifyComplaintUpdate(complaint, complaint.userId);
      }

      res.json({ success: true, message: 'Status updated', data: complaint });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
);

// ── POST /:id/upvote ──────────────────────────────────────────────────────
router.post('/:id/upvote', protect, async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) return res.status(404).json({ success: false, message: 'Not found' });

    const uid = req.user._id;
    const alreadyUpvoted = complaint.upvotedBy.includes(uid);
    if (alreadyUpvoted) {
      complaint.upvotedBy.pull(uid);
      complaint.upvotes = Math.max(0, complaint.upvotes - 1);
    } else {
      complaint.upvotedBy.push(uid);
      complaint.upvotes += 1;
    }
    await complaint.save();
    res.json({ success: true, upvotes: complaint.upvotes, upvoted: !alreadyUpvoted });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
