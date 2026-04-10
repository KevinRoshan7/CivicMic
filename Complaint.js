const mongoose = require('mongoose');

const statusHistorySchema = new mongoose.Schema({
  status:    { type: String, required: true },
  note:      { type: String },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  timestamp: { type: Date, default: Date.now },
});

const complaintSchema = new mongoose.Schema({
  ticketId: {
    type: String, unique: true,
    default: () => `CM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2,6).toUpperCase()}`,
  },

  // ── Complainant ─────────────────────────────────────────────────────────
  userId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  isAnonymous: { type: Boolean, default: false },

  // ── Content ──────────────────────────────────────────────────────────────
  title:       { type: String, maxlength: 200 },
  description: { type: String, required: true, maxlength: 5000 },
  language:    { type: String, enum: ['en','ta','hi','te'], default: 'en' },
  transcription: { type: String },           // original language transcription
  translatedText: { type: String },          // English translation

  // ── Voice / Media ─────────────────────────────────────────────────────
  audioUrl:  { type: String },               // S3 or local URL
  audioKey:  { type: String },               // S3 key for deletion
  photos:    [{ type: String }],             // Array of S3 URLs
  duration:  { type: Number },               // seconds

  // ── Classification (AI-auto-filled or manual) ─────────────────────────
  category: {
    type: String,
    enum: ['electricity','water','roads','sanitation','corruption',
           'health','education','ration','other'],
    default: 'other',
  },
  department: { type: String },
  priority: {
    type: String,
    enum: ['low','medium','high','critical'],
    default: 'medium',
  },
  tags: [{ type: String }],

  // ── Location ─────────────────────────────────────────────────────────
  location: {
    address:  { type: String },
    district: { type: String },
    pincode:  { type: String },
    state:    { type: String, default: 'Tamil Nadu' },
    coordinates: {
      type: { type: String, enum: ['Point'] },
      coordinates: [Number],
    },
  },

  // ── Workflow ─────────────────────────────────────────────────────────
  status: {
    type: String,
    enum: ['submitted','assigned','in_review','in_progress','resolved','rejected','closed'],
    default: 'submitted',
  },
  assignedTo:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  assignedAt:    { type: Date },
  resolvedAt:    { type: Date },
  resolutionNote: { type: String },
  statusHistory: [statusHistorySchema],

  // ── Engagement ────────────────────────────────────────────────────────
  upvotes:       { type: Number, default: 0 },
  upvotedBy:     [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  viewCount:     { type: Number, default: 0 },

  // ── SLA ───────────────────────────────────────────────────────────────
  slaDeadline:   { type: Date },
  slaBreached:   { type: Boolean, default: false },

  // ── Fake-news check result ────────────────────────────────────────────
  factCheckResult: {
    verdict:    { type: String, enum: ['true','false','unverified'] },
    confidence: { type: Number },
    source:     { type: String },
    checkedAt:  { type: Date },
  },

}, { timestamps: true });

complaintSchema.index({ 'location.coordinates': '2dsphere' });
complaintSchema.index({ status: 1, category: 1, createdAt: -1 });
complaintSchema.index({ userId: 1, createdAt: -1 });
complaintSchema.index({ ticketId: 1 });

// Auto-set SLA based on priority
complaintSchema.pre('save', function (next) {
  if (this.isNew) {
    const slaDays = { critical: 1, high: 3, medium: 7, low: 14 };
    const days = slaDays[this.priority] || 7;
    this.slaDeadline = new Date(Date.now() + days * 86400000);
    this.statusHistory.push({ status: 'submitted', note: 'Complaint received' });
  }
  next();
});

const Complaint = mongoose.model('Complaint', complaintSchema);
module.exports = Complaint;
