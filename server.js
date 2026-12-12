require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const path = require('path');
const { initDatabase, getDbReady } = require('./database');
const { authLimiter, aiLimiter } = require('./middleware/rateLimiter');
const auditLog = require('./middleware/auditLog');
const { initVectorStore } = require('./services/vectorStore');
const cron = require('node-cron');
const { runAllWeeklySummaries } = require('./services/weeklySummary');
const { initReminders } = require('./services/reminders');

const app = express();
const PORT = process.env.PORT || 8080;

// Security Headers via Helmet (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "https://checkout.razorpay.com", "https://checkout.payu.in", "https://test.payu.in", "https://accounts.google.com"],
      scriptSrcAttr: ["'none'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://accounts.google.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "data:", "blob:", "https://*"],
      frameSrc: ["'self'", "https://api.razorpay.com", "https://checkout.razorpay.com", "https://secure.payu.in", "https://test.payu.in", "https://accounts.google.com"],
      connectSrc: ["'self'", "https://api.razorpay.com", "https://lumberjack.razorpay.com", "https://secure.payu.in", "https://test.payu.in", "https://accounts.google.com", "https://*.railway.app", "https://*.upstash.io", "https://api.groq.com", "http://localhost:*", "ws://localhost:*"],
      formAction: ["'self'", "https://payu.in", "https://*.payu.in"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null
    }
  },
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  },
  frameguard: {
    action: 'deny'
  },
  referrerPolicy: {
    policy: 'strict-origin-when-cross-origin'
  },
  noSniff: true
}));

// Enable CORS
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Support URL-encoded bodies for PayU POST returns and preserve rawBody for Razorpay webhooks
app.use(express.urlencoded({ extended: true }));
app.use(express.json({
  verify: (req, _res, buf) => {
    req.rawBody = buf.toString('utf8');
  }
}));

// Global Audit Log for write operations
app.use(auditLog);

// Database readiness check middleware to handle cold starts cleanly
app.use((req, res, next) => {
  if (req.path === '/api/db-status') {
    return res.json({ ready: getDbReady() });
  }
  
  if (req.path.startsWith('/api/') && !getDbReady()) {
    return res.status(503).json({
      status: 'waking_up',
      error: 'Database is warming up. This usually takes 10-25 seconds on a cold start. Please wait...'
    });
  }
  next();
});

// Initialize Database Table Structures
initDatabase();

// Initialize Vector Store (RAG)
initVectorStore();

// Initialize Medication Reminders Cron Jobs
initReminders();

// Schedule Weekly Summaries (Every Monday at 9:00 AM server time)
if (process.env.NODE_ENV !== 'test') {
  cron.schedule('0 9 * * 1', () => {
    runAllWeeklySummaries();
  });
}

// API Routers
app.use('/api/auth', authLimiter, require('./routes/auth'));
app.use('/api/profile', require('./routes/profile'));
app.use('/api/medications', require('./routes/medications'));
app.use('/api/vitals', require('./routes/vitals'));
app.use('/api/glucose', require('./routes/glucose'));
app.use('/api/weight', require('./routes/weight'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/ai', aiLimiter, require('./routes/ai'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/subscription', require('./routes/subscription'));

// Serve Frontend Static Build Assets in Production
const clientBuildPath = path.join(__dirname, 'client', 'dist');
app.use((req, res, next) => {
  const normalizedPath = req.path.replace(/\/+$/, '') || '/';
  if (['/login', '/register', '/checkout'].includes(normalizedPath)) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  next();
});
app.use(express.static(clientBuildPath));

// Keep client-side account routes available while returning a real 404 elsewhere.
app.get('*', (req, res) => {
  const normalizedPath = req.path.replace(/\/+$/, '') || '/';

  if (normalizedPath.startsWith('/api/')) {
    return res.status(404).json({ error: 'Not found' });
  }

  if (['/login', '/register', '/checkout'].includes(normalizedPath)) {
    return res.sendFile(path.join(clientBuildPath, 'index.html'), (err) => {
      if (err && !res.headersSent) {
        res.status(503).send('VitalDiary client build is not available.');
      }
    });
  }

  return res.status(404).sendFile(path.join(clientBuildPath, '404.html'), (err) => {
    if (err && !res.headersSent) {
      res.status(404).type('text').send('Page not found');
    }
  });
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
}

module.exports = app;
