/**
 * Notification Service
 * Sends in-app, SMS, and push notifications
 */

const Notification = require('../models/Notification');

// ── In-App ─────────────────────────────────────────────────────────────────
const createInAppNotification = async ({ userId, type, title, body, data }) => {
  return await Notification.create({ userId, type, title, body, data, channel: 'in_app' });
};

// ── SMS via Twilio ─────────────────────────────────────────────────────────
const sendSMS = async (mobile, message) => {
  if (process.env.NODE_ENV === 'development') {
    console.log(`📨  SMS to +91${mobile}: ${message}`);
    return;
  }
  try {
    const twilio = require('twilio')(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    await twilio.messages.create({
      body: message,
      from: process.env.TWILIO_PHONE_NUMBER,
      to:   `+91${mobile}`,
    });
  } catch (err) {
    console.error('SMS error:', err.message);
  }
};

// ── Complaint Status Update ────────────────────────────────────────────────
const notifyComplaintUpdate = async (complaint, user) => {
  const statusLabels = {
    submitted: 'received',
    assigned: 'assigned to an officer',
    in_review: 'under review',
    in_progress: 'in progress',
    resolved: 'resolved ✅',
    rejected: 'rejected',
  };

  const label = statusLabels[complaint.status] || complaint.status;
  const title = `Complaint ${complaint.ticketId} Update`;
  const body  = `Your complaint has been ${label}. ${complaint.resolutionNote || ''}`;

  await createInAppNotification({
    userId: user._id,
    type:   'complaint_update',
    title,
    body,
    data:   { ticketId: complaint.ticketId, status: complaint.status },
  });

  if (user.mobile) {
    await sendSMS(user.mobile, `CivicMic: ${title} — ${body}`);
  }
};

// ── SOS Acknowledged ──────────────────────────────────────────────────────
const notifySOSAcknowledged = async (sos, user) => {
  await createInAppNotification({
    userId: user._id,
    type:   'sos_ack',
    title:  'SOS Alert Acknowledged',
    body:   'Your SOS alert has been received and emergency services are being notified.',
    data:   { sosId: sos._id },
  });
  if (user.mobile) {
    await sendSMS(user.mobile, 'CivicMic: Your SOS alert has been acknowledged. Help is on the way!');
  }
};

module.exports = {
  createInAppNotification,
  sendSMS,
  notifyComplaintUpdate,
  notifySOSAcknowledged,
};
