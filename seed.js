/**
 * Seed Script
 * Run: node utils/seed.js
 * Populates DB with sample schemes, an admin user, and sample complaints
 */

require('dotenv').config({ path: '../.env' });
const mongoose = require('mongoose');
const User     = require('../models/User');
const Scheme   = require('../models/Scheme');
const Complaint = require('../models/Complaint');

const SCHEMES = [
  {
    name: 'Kalaignar Magalir Urimai Thogai',
    nameLocal: { ta: 'கலைஞர் மகளிர் உரிமைத் தொகை' },
    department: 'Social Welfare Department',
    category: 'women',
    description: 'Monthly financial assistance of ₹1000 to women heads of households.',
    eligibility: 'Women who are head of the family, resident of Tamil Nadu',
    benefits: '₹1000 per month deposited directly to bank account',
    documents: ['Aadhaar Card', 'Ration Card', 'Bank Passbook'],
    applyUrl: 'https://moovalur.cmguy.tn.gov.in/',
    helpline: '1800-425-5901',
    isActive: true,
    keywords: ['women', 'money', 'paise', 'help', 'financial', ' உரிமை', 'தொகை'],
  },
  {
    name: 'Chief Minister\'s Comprehensive Health Insurance Scheme (CMCHIS)',
    department: 'Health and Family Welfare Department',
    category: 'health',
    description: 'Free health insurance up to ₹5 lakh for below poverty line families.',
    eligibility: 'Families with annual income below ₹72,000; BPL card holders',
    benefits: '₹5 lakh per family per year for listed medical procedures',
    documents: ['Aadhaar', 'Income Certificate', 'Ration Card'],
    applyUrl: 'https://www.cmchistn.com/',
    helpline: '1800-425-3993',
    isActive: true,
    keywords: ['health', 'hospital', 'medical', 'insurance', 'treatment', 'cancer', 'surgery'],
  },
  {
    name: 'Pradhan Mantri Awas Yojana – Gramin (PMAY-G)',
    department: 'Rural Development Department',
    category: 'housing',
    description: 'Financial assistance to build/upgrade pucca houses in rural areas.',
    eligibility: 'Homeless families or those living in kutcha/dilapidated houses in rural areas',
    benefits: '₹1.2 lakh (plain) / ₹1.3 lakh (hills/NE) for house construction',
    documents: ['Aadhaar', 'SECC Data', 'Bank Account'],
    applyUrl: 'https://pmayg.nic.in/',
    helpline: '1800-11-6446',
    isActive: true,
    keywords: ['house', 'home', 'shelter', 'வீடு', 'rural', 'construction'],
  },
  {
    name: 'PM Kisan Samman Nidhi',
    department: 'Agriculture Department',
    category: 'agriculture',
    description: 'Income support of ₹6000 per year to small and marginal farmers.',
    eligibility: 'Farmers with up to 2 hectares of cultivable land',
    benefits: '₹2000 per instalment, 3 instalments per year',
    documents: ['Aadhaar', 'Land Records', 'Bank Passbook'],
    applyUrl: 'https://pmkisan.gov.in/',
    helpline: '155261',
    isActive: true,
    keywords: ['farmer', 'agriculture', 'land', 'crop', 'kisan', 'விவசாயி'],
  },
  {
    name: 'Tamil Nadu Free Laptop Scheme',
    department: 'School Education Department',
    category: 'education',
    description: 'Free laptops for students joining government colleges.',
    eligibility: 'Students admitted to government arts & science / polytechnic colleges',
    benefits: 'One free laptop per eligible student',
    documents: ['Admission Letter', 'Aadhaar', 'College ID'],
    applyUrl: 'https://www.tn.gov.in/',
    helpline: '044-28592573',
    isActive: true,
    keywords: ['laptop', 'student', 'college', 'education', 'மாணவர்', 'கல்வி'],
  },
  {
    name: 'Mukhyamantri Thozhilali Unavagam (CM Canteen)',
    department: 'Municipal Administration',
    category: 'other',
    description: 'Subsidised meals at ₹5 per plate at government canteens.',
    eligibility: 'Any citizen, especially daily wage workers',
    benefits: 'Full meal for ₹5 at designated canteens',
    documents: [],
    isActive: true,
    keywords: ['food', 'meal', 'canteen', 'சாப்பாடு', 'hunger', 'eat'],
  },
];

const connectAndSeed = async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/civicmic');
  console.log('Connected to MongoDB');

  // Clear existing
  await Promise.all([
    Scheme.deleteMany({}),
    User.deleteMany({ mobile: { $in: ['9000000001', '9000000002'] } }),
  ]);

  // Seed schemes
  await Scheme.insertMany(SCHEMES);
  console.log(`✅  ${SCHEMES.length} schemes seeded`);

  // Seed admin user
  const admin = await User.create({
    mobile: '9000000001',
    name:   'CivicMic Admin',
    role:   'admin',
    isVerified: true,
  });
  console.log(`✅  Admin user: ${admin.mobile}`);

  // Seed officer
  const officer = await User.create({
    mobile: '9000000002',
    name:   'Officer Kumar',
    role:   'officer',
    isVerified: true,
  });
  console.log(`✅  Officer user: ${officer.mobile}`);

  await mongoose.disconnect();
  console.log('\n🌱  Seeding complete!\n');
};

connectAndSeed().catch(err => {
  console.error('Seed error:', err);
  process.exit(1);
});
