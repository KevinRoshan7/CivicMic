# CivicMic — Full Stack Integration Guide

## Project Structure

```
civicmic/
├── backend/                  ← Node.js + Express + MongoDB
│   ├── server.js             ← Entry point
│   ├── .env.example          ← Copy to .env and fill values
│   ├── package.json
│   ├── config/
│   │   ├── db.js             ← MongoDB connection
│   │   └── redis.js          ← Redis (OTP cache)
│   ├── models/
│   │   ├── User.js
│   │   ├── Complaint.js
│   │   ├── SOS.js
│   │   ├── Scheme.js
│   │   └── Notification.js
│   ├── routes/
│   │   ├── auth.js           ← OTP login, JWT
│   │   ├── complaints.js     ← File, track, update complaints
│   │   ├── sos.js            ← SOS alerts
│   │   ├── schemes.js        ← Govt scheme search
│   │   ├── analytics.js      ← Dashboard stats
│   │   ├── notifications.js  ← In-app notifications
│   │   ├── admin.js          ← Admin panel
│   │   └── uploads.js        ← Audio/photo upload + STT
│   ├── middleware/
│   │   ├── auth.js           ← protect + authorize
│   │   └── validate.js       ← express-validator wrapper
│   ├── services/
│   │   ├── otpService.js     ← Twilio SMS + Redis OTP
│   │   ├── sttService.js     ← OpenAI Whisper / Google STT
│   │   └── notificationService.js
│   └── utils/
│       └── seed.js           ← Seed DB with sample data
└── frontend/
    └── civicmic_premium.html ← Drop-in frontend (API-connected)
```

---

## Step 1 — Prerequisites

Install these before starting:

- **Node.js** v18+ → https://nodejs.org
- **MongoDB** v6+ → https://www.mongodb.com/try/download/community
- **Redis** (optional, for OTP caching) → https://redis.io/download
- **Git**

---

## Step 2 — Backend Setup

### 2a. Install dependencies

```bash
cd civicmic-backend
npm install
```

### 2b. Configure environment

```bash
cp .env.example .env
```

Open `.env` and fill in the values:

| Variable | Required | Description |
|---|---|---|
| `MONGO_URI` | ✅ | Your MongoDB connection string |
| `JWT_SECRET` | ✅ | Any long random string (32+ chars) |
| `JWT_REFRESH_SECRET` | ✅ | Another long random string |
| `TWILIO_ACCOUNT_SID` | ⚠️ | From twilio.com (skip for dev mode) |
| `TWILIO_AUTH_TOKEN` | ⚠️ | From twilio.com |
| `TWILIO_PHONE_NUMBER` | ⚠️ | Your Twilio number |
| `OPENAI_API_KEY` | ⚠️ | For Whisper STT + AI classification |
| `REDIS_URL` | ⚡ | Optional — falls back to in-memory |

> **Dev Mode**: If `NODE_ENV=development`, OTP is printed to the console and SMS is not sent. You don't need Twilio to start.

### 2c. Start MongoDB

```bash
# macOS / Linux
mongod --dbpath /data/db

# Windows
"C:\Program Files\MongoDB\Server\6.0\bin\mongod.exe"
```

### 2d. Seed the database

```bash
node utils/seed.js
```

This creates:
- 6 Tamil Nadu government schemes
- Admin user (mobile: 9000000001)
- Officer user (mobile: 9000000002)

### 2e. Start the server

```bash
# Development (auto-restart on change)
npm run dev

# Production
npm start
```

Server runs at `http://localhost:5000`

Verify: `http://localhost:5000/health` → should return `{ "status": "ok" }`

---

## Step 3 — Frontend Setup

The frontend (`civicmic_premium.html`) is a **single HTML file** — no build step needed.

### 3a. Open directly (simplest)

Just open `civicmic_premium.html` in your browser. The API client at the top of the file points to `http://localhost:5000/api`.

```
file:///path/to/civicmic_premium.html
```

### 3b. Or serve with VS Code Live Server

Install the **Live Server** extension → right-click the HTML file → "Open with Live Server"

### 3c. Verify the connection

1. Open the HTML file in browser
2. Open browser DevTools → Network tab
3. On the login page, enter any 10-digit number and tap "Send OTP"
4. In your terminal where the backend is running, you should see:
   ```
   📱  OTP for +91XXXXXXXXXX: 123456
   ```
5. Enter that OTP → you're logged in!

---

## Step 4 — API Configuration

The API base URL is defined at the top of the `<script>` block in `civicmic_premium.html`:

```javascript
const API_BASE = 'http://localhost:5000/api';
```

**Change this for production:**

```javascript
const API_BASE = 'https://api.yourcivicmicapp.in/api';
```

### CORS

The backend already allows `http://localhost:3000` and `http://127.0.0.1:5500`. To add your domain:

```javascript
// server.js
app.use(cors({
  origin: [
    'https://yourcivicmicapp.in',
    'https://www.yourcivicmicapp.in',
    process.env.FRONTEND_URL,
  ],
  credentials: true,
}));
```

---

## Step 5 — Key API Endpoints Reference

### Authentication

| Method | Endpoint | Body | Auth |
|---|---|---|---|
| POST | `/api/auth/send-otp` | `{ mobile }` | Public |
| POST | `/api/auth/verify-otp` | `{ mobile, otp }` | Public |
| POST | `/api/auth/refresh` | `{ refreshToken }` | Public |
| POST | `/api/auth/logout` | — | Bearer |
| GET  | `/api/auth/me` | — | Bearer |
| PATCH | `/api/auth/me` | `{ name, language }` | Bearer |

### Complaints

| Method | Endpoint | Notes |
|---|---|---|
| POST | `/api/complaints` | Multipart: `audio` file + fields |
| GET  | `/api/complaints` | Citizen sees own; officer sees all |
| GET  | `/api/complaints/track/:ticketId` | Public |
| PATCH | `/api/complaints/:id/status` | Officer/Admin only |
| POST | `/api/complaints/:id/upvote` | Toggle upvote |

### SOS

| Method | Endpoint | Notes |
|---|---|---|
| POST | `/api/sos` | `{ alertType, latitude, longitude }` |
| GET  | `/api/sos` | Admin/Officer only |
| PATCH | `/api/sos/:id/ack` | Admin/Officer |

### Analytics

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/analytics/dashboard` | Public stats |
| GET | `/api/analytics/citizen` | Own stats (auth) |
| GET | `/api/analytics/trends` | Monthly data (admin) |

### Schemes

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/schemes?q=keyword&category=health` | Public search |
| POST | `/api/schemes` | Admin only |

---

## Step 6 — Voice Recording Flow

When a user taps the mic button:

1. **Browser** → `navigator.mediaDevices.getUserMedia({ audio: true })`
2. **Recorded audio blob** → `POST /api/uploads/audio` (multipart)
3. **Backend** → saves file → calls OpenAI Whisper → returns transcript
4. **Backend** → translates to English → classifies category/priority/dept
5. **Frontend** → shows transcript + classification to user
6. **User confirms** → `POST /api/complaints` with `{ description, language, category, ... }`
7. **Backend** → stores complaint → sends SMS notification → returns ticketId

---

## Step 7 — Production Deployment

### Backend — Deploy to Railway / Render / EC2

```bash
# Set all env variables in your hosting provider's dashboard
# Then:
npm start
```

### Frontend — Deploy to Netlify / Vercel / S3

1. Update `API_BASE` in `civicmic_premium.html` to your production API URL
2. Drag and drop the HTML file to Netlify → done!

### MongoDB Atlas (Cloud DB)

```
MONGO_URI=mongodb+srv://<user>:<pass>@cluster0.abc.mongodb.net/civicmic?retryWrites=true&w=majority
```

### Redis Cloud

```
REDIS_URL=redis://:password@redis-12345.c1.ap-south-1-1.ec2.cloud.redislabs.com:12345
```

---

## Step 8 — Admin Panel Access

To promote a user to admin, use the seed script (already done for mobile `9000000001`) or run:

```javascript
// In MongoDB shell / Compass
db.users.updateOne({ mobile: "9876543210" }, { $set: { role: "admin" } })
```

Admin endpoints are under `/api/admin/*` and require `role: "admin"`.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `CORS error` in browser | Add your frontend URL to `cors.origin` in `server.js` |
| `Cannot connect to MongoDB` | Ensure `mongod` is running; check `MONGO_URI` |
| OTP not received | Check console — in dev mode OTP is printed there |
| Audio upload fails | Check `uploads/audio/` folder exists and is writable |
| `JWT expired` error | Call `/api/auth/refresh` with the refresh token |
| Redis connection error | App falls back to in-memory OTP — this is fine for dev |

---

## Architecture Diagram

```
Browser (civicmic_premium.html)
    │
    │  HTTP/HTTPS  Bearer JWT
    ▼
Express API (server.js :5000)
    ├── /api/auth ──────────── Redis (OTP) + JWT
    ├── /api/complaints ─────── MongoDB + OpenAI Whisper
    ├── /api/sos ───────────── MongoDB + Twilio SMS
    ├── /api/schemes ───────── MongoDB (full-text search)
    ├── /api/analytics ──────── MongoDB Aggregation
    ├── /api/notifications ──── MongoDB
    ├── /api/admin ──────────── MongoDB (role-gated)
    └── /api/uploads ────────── Local disk / S3 + OpenAI Whisper
         │
         └── /uploads/audio/*   (static file serving)
```
