const mongoose = require('mongoose');
const bcrypt   = require('bcryptjs');

const userSchema = new mongoose.Schema({
  mobile: {
    type: String, required: true, unique: true,
    match: [/^[6-9]\d{9}$/, 'Invalid Indian mobile number'],
  },
  name:  { type: String, trim: true, maxlength: 100 },
  email: { type: String, lowercase: true, trim: true },
  role: {
    type: String,
    enum: ['citizen', 'officer', 'admin'],
    default: 'citizen',
  },
  language: {
    type: String,
    enum: ['en', 'ta', 'hi', 'te'],
    default: 'en',
  },
  location: {
    district:   { type: String },
    state:      { type: String, default: 'Tamil Nadu' },
    pincode:    { type: String },
    coordinates: {
      type: { type: String, enum: ['Point'] },
      coordinates: [Number],   // [lng, lat]
    },
  },
  isVerified:  { type: Boolean, default: false },
  isActive:    { type: Boolean, default: true },
  fcmToken:    { type: String },               // Push notification token
  totalComplaints: { type: Number, default: 0 },
  resolvedComplaints: { type: Number, default: 0 },
  lastLogin:   { type: Date },
  refreshToken: { type: String },
}, { timestamps: true });

userSchema.index({ 'location.coordinates': '2dsphere' });

// Strip sensitive fields from JSON output
userSchema.methods.toSafeJSON = function () {
  const obj = this.toObject();
  delete obj.refreshToken;
  return obj;
};

const User = mongoose.model('User', userSchema);
module.exports = User;
