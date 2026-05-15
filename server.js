require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');
const bcrypt = require('bcryptjs');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// ============================================================
// SECURITY MIDDLEWARE
// ============================================================

// Helmet — ตั้งค่า HTTP headers เพื่อความปลอดภัย
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'same-site' },
  contentSecurityPolicy: false, // ปิดสำหรับ dev; เปิดใน production
}));

// CORS — กำหนดว่า origin ไหนเรียก API ได้
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5500,http://127.0.0.1:5500,http://localhost:3000').split(',');
app.use(cors({
  origin: (origin, callback) => {
    // อนุญาต request ที่ไม่มี origin (เช่น curl, Postman, ไฟล์ HTML เปิดตรง)
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error(`CORS blocked: ${origin}`));
  },
  credentials: true,
}));

// Rate Limiter ทั่วไป — 100 req / 15 นาที ต่อ IP
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'คำขอมากเกินไป กรุณารอสักครู่ก่อนลองใหม่' },
});
app.use(generalLimiter);

// Rate Limiter สำหรับ Login — เข้มงวดกว่า (10 ครั้ง / 15 นาที)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'พยายามเข้าสู่ระบบมากเกินไป กรุณารอ 15 นาที' },
  skipSuccessfulRequests: true, // นับเฉพาะ request ที่ล้มเหลว
});

// Morgan — HTTP request logger
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ============================================================
// STATIC FILES — serve uploaded slips/images
// ============================================================
const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
app.use('/uploads', express.static(path.resolve(UPLOAD_DIR)));

// Static — serve the frontend HTML (ถ้าอยู่ใน public/)
app.use(express.static(path.join(__dirname, 'public')));

// ============================================================
// ROUTES
// ============================================================
const authRouter     = require('./routes/auth');
const roomsRouter    = require('./routes/rooms');
const billsRouter    = require('./routes/bills');
const settingsRouter = require('./routes/settings');

app.use('/api/auth',     loginLimiter, authRouter);  // Login มี rate limit เข้มงวด
app.use('/api/rooms',    roomsRouter);
app.use('/api/bills',    billsRouter);
app.use('/api/settings', settingsRouter);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'Server is running', timestamp: new Date().toISOString() });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: `ไม่พบ endpoint: ${req.method} ${req.path}` });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('[ERROR]', err.message || err);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ success: false, message: 'ไฟล์มีขนาดใหญ่เกินไป (สูงสุด 5MB)' });
  }
  if (err.message?.startsWith('CORS')) {
    return res.status(403).json({ success: false, message: err.message });
  }
  res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์' });
});

// ============================================================
// INIT — ตรวจสอบ MongoDB connection
// ============================================================
async function initDB() {
  const { Admin } = require('./middleware/db');
  // รอให้ mongoose connect สำเร็จ
  await new Promise(resolve => setTimeout(resolve, 1500));
  const existing = await Admin.findOne({ role: 'admin' });
  if (!existing) {
    console.log('[INIT] ⚠️  ไม่พบ Admin — กรุณารัน "node setup.js" ก่อนใช้งาน');
  } else {
    console.log('[INIT] ✅ พบ Admin ในระบบแล้ว พร้อมใช้งาน');
  }
}

// ============================================================
// START SERVER
// ============================================================
initDB().then(() => {
  app.listen(PORT, () => {
    console.log('');
    console.log('╔══════════════════════════════════════════════╗');
    console.log('║     🏠 ระบบห้องเช่า — Backend Server         ║');
    console.log('╠══════════════════════════════════════════════╣');
    console.log(`║  🚀 Server:   http://localhost:${PORT}           ║`);
    console.log(`║  📂 Uploads:  ${UPLOAD_DIR.padEnd(30)}║`);
    console.log(`║  🌍 ENV:      ${(process.env.NODE_ENV || 'development').padEnd(30)}║`);
    console.log('╠══════════════════════════════════════════════╣');
    console.log('║  🔑 Admin:   room=admin  pw=admin1234        ║');
    console.log('║  👤 ห้อง 101: pw=1234                        ║');
    console.log('║  👤 ห้อง 202: pw=5678                        ║');
    console.log('║  👤 ห้อง 301: pw=9999                        ║');
    console.log('╚══════════════════════════════════════════════╝');
    console.log('');
  });
}).catch((err) => {
  console.error('[FATAL] ไม่สามารถเริ่มเซิร์ฟเวอร์ได้:', err);
  process.exit(1);
});
