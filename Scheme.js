const mongoose = require('mongoose');

const schemeSchema = new mongoose.Schema({
  name:        { type: String, required: true },
  nameLocal:   { type: Map, of: String },   // { ta: '...', hi: '...', te: '...' }
  department:  { type: String, required: true },
  category:    { type: String, enum: ['agriculture','health','education','housing','women','youth','elderly','disability','other'] },
  description: { type: String },
  eligibility: { type: String },
  benefits:    { type: String },
  documents:   [{ type: String }],
  applyUrl:    { type: String },
  helpline:    { type: String },
  isActive:    { type: Boolean, default: true },
  state:       { type: String, default: 'Tamil Nadu' },
  keywords:    [{ type: String }],   // for search
}, { timestamps: true });

schemeSchema.index({ keywords: 'text', name: 'text', description: 'text' });

const Scheme = mongoose.model('Scheme', schemeSchema);
module.exports = Scheme;
