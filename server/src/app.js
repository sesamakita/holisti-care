import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import anamnesisRoutes from './routes/anamnesisRoutes.js';
import patientRoutes from './routes/patientRoutes.js';
import authRoutes from './routes/authRoutes.js';
import directoryRoutes from './routes/directoryRoutes.js';
import providerRoutes from './routes/providerRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import platformRoutes from './routes/platformRoutes.js';
import walletRoutes from './routes/walletRoutes.js';

dotenv.config();

const app = express();

function createRateLimiter({ windowMs, max, message }) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || 'unknown';
    const now = Date.now();
    const record = hits.get(key);
    if (!record || now > record.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      if (hits.size > 5000) {
        for (const [k, v] of hits.entries()) {
          if (now > v.resetAt) hits.delete(k);
        }
      }
      return next();
    }
    record.count += 1;
    if (record.count > max) {
      return res.status(429).json({ success: false, message });
    }
    return next();
  };
}

const allowedOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
  : null;

// Middlewares
app.use(cors({
  origin: allowedOrigins && allowedOrigins.length > 0 ? allowedOrigins : '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '1mb' }));

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 40,
  message: 'Terlalu banyak percobaan login/registrasi. Coba kembali dalam beberapa menit.'
});
const aiLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 80,
  message: 'Terlalu banyak permintaan AI dalam waktu singkat. Mohon tunggu sebentar.'
});

// Routes
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'LayananSehat Backend API',
    time: new Date().toISOString()
  });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/directory', directoryRoutes);
app.use('/api/provider', providerRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/platform', platformRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/anamnesis', aiLimiter, anamnesisRoutes);
app.use('/api/patients', patientRoutes);

// Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err);
  res.status(500).json({
    success: false,
    message: err.message || 'Terjadi kesalahan internal pada server LayananSehat.'
  });
});

export default app;
