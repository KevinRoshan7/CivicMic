/**
 * SOS Routes
 * POST /api/sos           — trigger SOS alert
 * GET  /api/sos           — admin/officer: list active alerts
 * PATCH /api/sos/:id/ack  — acknowledge
 * PATCH /api/sos/:id/resolve — resolve
 */

const express = require('express');
const router  = express.Router();
const { body } = require('express-validator');

const SOS      = require('../models/SOS');
const User     = require('../models/User');
const { protect, authorize } = require('../middleware/auth');
const { validate }           = require('../middleware/validate');
const { notifySOSAcknowledged, sendSMS } = require('../services/notificationService');

const DEPT_NUMBERS = {
  medical: '108',
  police:  '100',
  fire:    '101',
  general: '112',
};

// ── POST / — Trigger SOS ──────────────────────────────────────────────────
router.post('/', protect,
  [
    body('alertType').optional().isIn(['medical','police','fire','general']),
    body('message').optional().isString().isLength({ max: 500 }),
    body('latitude').optional().isFloat(),
    body('longitude').optional().isFloat(),
  ],
  validate,
  async (req, res) => {
    try {
      const { alertType = 'general', message, latitude, longitude, address, district } = req.body;

      const locationData = { address, district };
      if (latitude && longitude) {
        locationData.coordinates = {
          type: 'Point',
          coordinates: [parseFloat(longitude), parseFloat(latitude)],
        };
      }

      const sos = await SOS.create({
        userId:    req.user._id,
        alertType,
        message,
        location:  locationData,
        departmentsNotified: [DEPT_NUMBERS[alertType]],
      });

      // Notify the user
      await notifySOSAcknowledged(sos, req.user);

      // In production: trigger actual emergency routing / webhooks
      console.log(`🚨 SOS Alert from ${req.user.mobile} — Type: ${alertType}`);

      res.status(201).json({
        success: true,
        message: 'SOS alert triggered. Help is on the way!',
        sosId:   sos._id,
        departmentsNotified: sos.departmentsNotified,
      });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
);

// ── GET / — List Alerts ───────────────────────────────────────────────────
router.get('/', protect, authorize('admin','officer'), async (req, res) => {
  try {
    const { status = 'active', page = 1, limit = 20 } = req.query;
    const filter = {};
    if (status !== 'all') filter.status = status;

    const alerts = await SOS.find(filter)
      .sort('-createdAt')
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .populate('userId', 'name mobile');

    res.json({ success: true, data: alerts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── PATCH /:id/ack ────────────────────────────────────────────────────────
router.patch('/:id/ack', protect, authorize('admin','officer'), async (req, res) => {
  try {
    const sos = await SOS.findByIdAndUpdate(req.params.id,
      { status: 'acknowledged', acknowledgedBy: req.user._id, acknowledgedAt: new Date() },
      { new: true }
    );
    if (!sos) return res.status(404).json({ success: false, message: 'SOS not found' });
    res.json({ success: true, data: sos });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── PATCH /:id/resolve ────────────────────────────────────────────────────
router.patch('/:id/resolve', protect, authorize('admin','officer'), async (req, res) => {
  try {
    const sos = await SOS.findByIdAndUpdate(req.params.id,
      { status: 'resolved', resolvedAt: new Date() },
      { new: true }
    );
    if (!sos) return res.status(404).json({ success: false, message: 'SOS not found' });
    res.json({ success: true, data: sos });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
