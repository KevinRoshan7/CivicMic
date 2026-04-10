/**
 * Auth Routes
 * POST /api/auth/send-otp
 * POST /api/auth/verify-otp
 * POST /api/auth/refresh
 * POST /api/auth/logout
 * GET  /api/auth/me
 */

const express = require('express');
const jwt     = require('jsonwebtoken');
const { body } = require('express-validator');
const router  = express.Router();

const User      = require('../models/User');
const { generateOTP, storeOTP, verifyOTP, sendOTPSMS } = require('../services/otpService');
const { protect }  = require('../middleware/auth');
const { validate } = require('../middleware/validate');

// ── Helper: issue tokens ──────────────────────────────────────────────────
const issueTokens = (userId) => {
  const access = jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
  const refresh = jwt.sign({ id: userId }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  });
  return { access, refresh };
};

// ── POST /send-otp ────────────────────────────────────────────────────────
router.post('/send-otp',
  [
    body('mobile')
      .trim()
      .matches(/^[6-9]\d{9}$/)
      .withMessage('Enter a valid 10-digit Indian mobile number'),
  ],
  validate,
  async (req, res) => {
    try {
      const { mobile } = req.body;
      const otp = generateOTP();
      await storeOTP(mobile, otp);
      const smsResult = await sendOTPSMS(mobile, otp);

      // Find or create user record (so we have it for later)
      await User.findOneAndUpdate(
        { mobile },
        { mobile },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );

      res.json({
        success: true,
        message: `OTP sent to +91${mobile}`,
        // Only expose OTP in development
        ...(process.env.NODE_ENV === 'development' && { otp }),
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, message: 'Failed to send OTP' });
    }
  }
);

// ── POST /verify-otp ──────────────────────────────────────────────────────
router.post('/verify-otp',
  [
    body('mobile').trim().matches(/^[6-9]\d{9}$/).withMessage('Invalid mobile'),
    body('otp').trim().isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits'),
  ],
  validate,
  async (req, res) => {
    try {
      const { mobile, otp } = req.body;
      const result = await verifyOTP(mobile, otp);

      if (!result.valid) {
        return res.status(400).json({ success: false, message: result.reason });
      }

      const user = await User.findOneAndUpdate(
        { mobile },
        { isVerified: true, lastLogin: new Date() },
        { new: true }
      );

      const { access, refresh } = issueTokens(user._id);
      user.refreshToken = refresh;
      await user.save();

      res.json({
        success: true,
        message: 'Login successful',
        token: access,
        refreshToken: refresh,
        user: user.toSafeJSON(),
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, message: 'Verification failed' });
    }
  }
);

// ── POST /refresh ─────────────────────────────────────────────────────────
router.post('/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(401).json({ success: false, message: 'No refresh token' });

    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const user = await User.findById(decoded.id);
    if (!user || user.refreshToken !== refreshToken) {
      return res.status(401).json({ success: false, message: 'Invalid refresh token' });
    }

    const { access, refresh: newRefresh } = issueTokens(user._id);
    user.refreshToken = newRefresh;
    await user.save();

    res.json({ success: true, token: access, refreshToken: newRefresh });
  } catch {
    res.status(401).json({ success: false, message: 'Refresh token expired' });
  }
});

// ── POST /logout ──────────────────────────────────────────────────────────
router.post('/logout', protect, async (req, res) => {
  req.user.refreshToken = null;
  await req.user.save();
  res.json({ success: true, message: 'Logged out successfully' });
});

// ── GET /me ───────────────────────────────────────────────────────────────
router.get('/me', protect, async (req, res) => {
  res.json({ success: true, user: req.user.toSafeJSON() });
});

// ── PATCH /me ─────────────────────────────────────────────────────────────
router.patch('/me', protect,
  [
    body('name').optional().trim().isLength({ min: 2, max: 100 }),
    body('email').optional().isEmail(),
    body('language').optional().isIn(['en','ta','hi','te']),
  ],
  validate,
  async (req, res) => {
    const allowed = ['name','email','language','fcmToken'];
    const updates = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });
    const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true });
    res.json({ success: true, user: user.toSafeJSON() });
  }
);

module.exports = router;
