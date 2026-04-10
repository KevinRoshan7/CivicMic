/**
 * Analytics Routes
 * GET /api/analytics/dashboard  — platform-wide stats (public)
 * GET /api/analytics/citizen    — citizen's own stats (protected)
 * GET /api/analytics/heatmap    — location-based complaint density (admin)
 */

const express    = require('express');
const router     = express.Router();
const Complaint  = require('../models/Complaint');
const SOS        = require('../models/SOS');
const User       = require('../models/User');
const { protect, authorize } = require('../middleware/auth');

// ── GET /dashboard — Public Stats ─────────────────────────────────────────
router.get('/dashboard', async (req, res) => {
  try {
    const [
      totalComplaints,
      resolvedComplaints,
      totalSOS,
      totalUsers,
      byCategory,
      byStatus,
      recentComplaints,
    ] = await Promise.all([
      Complaint.countDocuments(),
      Complaint.countDocuments({ status: 'resolved' }),
      SOS.countDocuments(),
      User.countDocuments({ role: 'citizen' }),
      Complaint.aggregate([
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Complaint.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Complaint.find()
        .sort('-createdAt')
        .limit(5)
        .select('ticketId category priority status createdAt'),
    ]);

    const resolutionRate = totalComplaints > 0
      ? Math.round((resolvedComplaints / totalComplaints) * 100)
      : 0;

    res.json({
      success: true,
      data: {
        totalComplaints,
        resolvedComplaints,
        pendingComplaints: totalComplaints - resolvedComplaints,
        totalSOS,
        totalUsers,
        resolutionRate,
        byCategory,
        byStatus,
        recentComplaints,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /citizen — Citizen's own stats ───────────────────────────────────
router.get('/citizen', protect, async (req, res) => {
  try {
    const uid = req.user._id;
    const [total, resolved, byStatus, recent] = await Promise.all([
      Complaint.countDocuments({ userId: uid }),
      Complaint.countDocuments({ userId: uid, status: 'resolved' }),
      Complaint.aggregate([
        { $match: { userId: uid } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Complaint.find({ userId: uid })
        .sort('-createdAt')
        .limit(5)
        .select('ticketId category status priority createdAt'),
    ]);

    res.json({
      success: true,
      data: {
        total, resolved,
        pending: total - resolved,
        byStatus,
        recentComplaints: recent,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /heatmap — Geospatial density (admin) ─────────────────────────────
router.get('/heatmap', protect, authorize('admin', 'officer'), async (req, res) => {
  try {
    const points = await Complaint.find({
      'location.coordinates': { $exists: true },
    }).select('location.coordinates category priority status');

    res.json({ success: true, data: points });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /trends — Monthly complaint trends (admin) ────────────────────────
router.get('/trends', protect, authorize('admin', 'officer'), async (req, res) => {
  try {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const trends = await Complaint.aggregate([
      { $match: { createdAt: { $gte: sixMonthsAgo } } },
      {
        $group: {
          _id: {
            year:  { $year: '$createdAt' },
            month: { $month: '$createdAt' },
          },
          count: { $sum: 1 },
          resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);

    res.json({ success: true, data: trends });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
