/**
 * OTP Service
 * Generates, stores (Redis or in-memory fallback) and verifies 6-digit OTPs
 * Sends via Twilio SMS
 */

const { getRedis } = require('../config/redis');

// In-memory fallback when Redis is unavailable
const memStore = new Map();

const OTP_TTL = parseInt(process.env.OTP_EXPIRE_MINUTES || 10) * 60; // seconds

// ── Generate ──────────────────────────────────────────────────────────────
const generateOTP = () => String(Math.floor(100000 + Math.random() * 900000));

// ── Store ─────────────────────────────────────────────────────────────────
const storeOTP = async (mobile, otp) => {
  const key = `otp:${mobile}`;
  const redis = getRedis();
  if (redis) {
    await redis.set(key, otp, { EX: OTP_TTL });
  } else {
    memStore.set(key, { otp, exp: Date.now() + OTP_TTL * 1000 });
  }
};

// ── Verify ────────────────────────────────────────────────────────────────
const verifyOTP = async (mobile, enteredOtp) => {
  const key = `otp:${mobile}`;
  const redis = getRedis();

  let storedOtp;
  if (redis) {
    storedOtp = await redis.get(key);
  } else {
    const entry = memStore.get(key);
    if (entry && entry.exp > Date.now()) storedOtp = entry.otp;
  }

  if (!storedOtp) return { valid: false, reason: 'OTP expired or not found' };
  if (storedOtp !== enteredOtp) return { valid: false, reason: 'Incorrect OTP' };

  // Invalidate after use
  if (redis) await redis.del(key);
  else memStore.delete(key);

  return { valid: true };
};

// ── Send SMS ──────────────────────────────────────────────────────────────
const sendOTPSMS = async (mobile, otp) => {
  // DEV mode: skip actual SMS, log to console
  if (process.env.NODE_ENV === 'development') {
    console.log(`\n📱  OTP for +91${mobile}: ${otp}\n`);
    return { success: true, sid: 'dev-mode' };
  }

  try {
    const twilio = require('twilio')(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
    );
    const msg = await twilio.messages.create({
      body: `Your CivicMic OTP is ${otp}. Valid for ${process.env.OTP_EXPIRE_MINUTES || 10} minutes. Do not share with anyone.`,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: `+91${mobile}`,
    });
    return { success: true, sid: msg.sid };
  } catch (err) {
    console.error('Twilio error:', err.message);
    return { success: false, error: err.message };
  }
};

module.exports = { generateOTP, storeOTP, verifyOTP, sendOTPSMS };
