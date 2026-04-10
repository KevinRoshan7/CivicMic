/**
 * Schemes Routes
 * GET /api/schemes         — search/list govt schemes
 * GET /api/schemes/:id     — get scheme detail
 * POST /api/schemes        — admin: add scheme
 */

const express = require('express');
const router  = express.Router();
const { body } = require('express-validator');

const Scheme = require('../models/Scheme');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

// ── GET / — Search Schemes ────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const { q, category, page = 1, limit = 12 } = req.query;
    const filter = { isActive: true };
    if (category) filter.category = category;

    let query;
    if (q) {
      query = Scheme.find({ ...filter, $text: { $search: q } }, { score: { $meta: 'textScore' } })
                    .sort({ score: { $meta: 'textScore' } });
    } else {
      query = Scheme.find(filter).sort('-createdAt');
    }

    const [schemes, total] = await Promise.all([
      query.skip((page - 1) * parseInt(limit)).limit(parseInt(limit)),
      Scheme.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: schemes,
      pagination: { total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /:id ───────────────────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const scheme = await Scheme.findById(req.params.id);
    if (!scheme) return res.status(404).json({ success: false, message: 'Scheme not found' });
    res.json({ success: true, data: scheme });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST / — Admin: Add Scheme ────────────────────────────────────────────
router.post('/', protect, authorize('admin'),
  [
    body('name').notEmpty().trim(),
    body('department').notEmpty().trim(),
    body('category').optional().isIn(['agriculture','health','education','housing','women','youth','elderly','disability','other']),
  ],
  validate,
  async (req, res) => {
    try {
      const scheme = await Scheme.create(req.body);
      res.status(201).json({ success: true, data: scheme });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
);

// ── PATCH /:id — Admin: Update Scheme ────────────────────────────────────
router.patch('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const scheme = await Scheme.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!scheme) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, data: scheme });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
