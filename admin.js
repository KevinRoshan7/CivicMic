/**
 * Admin Routes (role: admin only)
 * GET    /api/admin/users          — list all users
 * PATCH  /api/admin/users/:id      — update user role / status
 * GET    /api/admin/complaints     — list all complaints with filters
 * POST   /api/admin/complaints/:id/assign — assign to officer
 * GET    /api/admin/overview       — high-level dashboard
 */

const express   = require('express');
const router    = express.Router();
const { body }  = require('express-validator');

const User      = require('../models/User');
const Complaint = require('../models/Complaint');
const SOS       = require('../models/SOS');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

// All admin routes require admin role
router.use(protect, authorize('admin'));

// ── GET /overview ─────────────────────────────────────────────────────────
router.get('/overview', async (req, res) => {
  try {
    const [users, complaints, activeSOS, slaBreached, pendingAssignment] = await Promise.all([
      User.countDocuments({ role: 'citizen' }),
      Complaint.countDocuments(),
      SOS.countDocuments({ status: 'active' }),
      Complaint.countDocuments({ slaBreached: true, status: { $nin: ['resolved','closed'] } }),
      Complaint.countDocuments({ assignedTo: null, status: 'submitted' }),
    ]);
    res.json({ success: true, data: { users, complaints, activeSOS, slaBreached, pendingAssignment } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /users ────────────────────────────────────────────────────────────
router.get('/users', async (req, res) => {
  try {
    const { role, page = 1, limit = 20, q } = req.query;
    const filter = {};
    if (role) filter.role = role;
    if (q) filter.$or = [
      { mobile: { $regex: q } },
      { name:   { $regex: q, $options: 'i' } },
    ];

    const [users, total] = await Promise.all([
      User.find(filter).sort('-createdAt')
        .skip((page - 1) * limit)
        .limit(parseInt(limit))
        .select('-refreshToken'),
      User.countDocuments(filter),
    ]);

    res.json({ success: true, data: users, pagination: { total, page: parseInt(page) } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── PATCH /users/:id ──────────────────────────────────────────────────────
router.patch('/users/:id',
  [
    body('role').optional().isIn(['citizen','officer','admin']),
    body('isActive').optional().isBoolean(),
  ],
  validate,
  async (req, res) => {
    try {
      const allowed = ['role','isActive','name','email'];
      const updates = {};
      allowed.forEach(k => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });
      const user = await User.findByIdAndUpdate(req.params.id, updates, { new: true }).select('-refreshToken');
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      res.json({ success: true, data: user });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
);

// ── GET /complaints ───────────────────────────────────────────────────────
router.get('/complaints', async (req, res) => {
  try {
    const { status, category, priority, district, page = 1, limit = 20, sort = '-createdAt' } = req.query;
    const filter = {};
    if (status)   filter.status   = status;
    if (category) filter.category = category;
    if (priority) filter.priority = priority;
    if (district) filter['location.district'] = district;

    const [complaints, total] = await Promise.all([
      Complaint.find(filter)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(parseInt(limit))
        .populate('userId', 'name mobile')
        .populate('assignedTo', 'name mobile'),
      Complaint.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: complaints,
      pagination: { total, page: parseInt(page), pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /complaints/:id/assign ───────────────────────────────────────────
router.post('/complaints/:id/assign',
  [body('officerId').notEmpty().isMongoId()],
  validate,
  async (req, res) => {
    try {
      const { officerId } = req.body;
      const officer = await User.findOne({ _id: officerId, role: { $in: ['officer','admin'] } });
      if (!officer) return res.status(404).json({ success: false, message: 'Officer not found' });

      const complaint = await Complaint.findByIdAndUpdate(
        req.params.id,
        {
          assignedTo: officerId,
          assignedAt: new Date(),
          status: 'assigned',
          $push: { statusHistory: { status: 'assigned', note: `Assigned to ${officer.name || officer.mobile}`, updatedBy: req.user._id } },
        },
        { new: true }
      ).populate('userId assignedTo', 'name mobile');

      if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found' });
      res.json({ success: true, data: complaint });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
);

module.exports = router;
