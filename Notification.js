const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  userId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type:     { type: String, enum: ['complaint_update','sos_ack','scheme_match','system','sms_alert'], default: 'system' },
  title:    { type: String, required: true },
  body:     { type: String, required: true },
  data:     { type: mongoose.Schema.Types.Mixed },   // extra payload
  isRead:   { type: Boolean, default: false },
  readAt:   { type: Date },
  channel:  { type: String, enum: ['in_app','sms','push'], default: 'in_app' },
}, { timestamps: true });

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

const Notification = mongoose.model('Notification', notificationSchema);
module.exports = Notification;
