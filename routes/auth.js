const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const { dbQuery } = require('../database');
const authenticateToken = require('../middleware/auth');
const validate = require('../middleware/validate');
const { registerSchema, loginSchema, otpVerifySchema, googleAuthSchema } = require('../schemas/auth.schema');
const { deleteUserEmbeddings } = require('../services/vectorStore');
const { invalidateCache } = require('../services/cache');
const { sendOtpEmail } = require('../services/email');

const JWT_SECRET = process.env.JWT_SECRET || '5fa886b2925e167df6a334b148143d8618f47b29184e98271046f8d0273fcf3e';

function getGoogleClientId() {
  return (process.env.GOOGLE_CLIENT_ID || '').replace(/^["']|["']$/g, '').trim() || null;
}

/**
 * Checks subscription expiry, updates DB if expired, and returns signed JWT + sanitized user payload.
 */
async function buildAuthSession(user) {
  const role = user.role || 'patient';
  let tier = user.tier || 'free';
  let subscription_status = user.subscription_status || 'inactive';

  if (tier === 'premium' && user.subscription_current_period_end) {
    const periodEnd = new Date(user.subscription_current_period_end).getTime();
    if (Number.isFinite(periodEnd) && Date.now() > periodEnd) {
      tier = 'free';
      subscription_status = 'expired';
      await dbQuery.run(
        `UPDATE users SET tier = 'free', subscription_status = 'expired' WHERE id = ?`,
        [user.id]
      );
    }
  }

  const token = jwt.sign({ id: user.id, email: user.email, role, tier }, JWT_SECRET, { expiresIn: '30d' });

  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      role,
      tier,
      subscription_status,
      subscription_plan: user.subscription_plan || null,
      subscription_current_period_end: user.subscription_current_period_end || null
    }
  };
}

function hashOtp(otp) {
  return crypto.createHash('sha256').update(String(otp)).digest('hex');
}

// 1. User Registration
router.post('/register', validate(registerSchema), async (req, res) => {
  const { email, password, role: requestedRole } = req.body;

  // Only allow 'patient' role during self-registration.
  // 'admin' can only be assigned directly in the database.
  const role = 'patient';

  try {
    // Check if email already exists
    const existingUser = await dbQuery.get('SELECT * FROM users WHERE email = ?', [email]);
    if (existingUser) {
      return res.status(400).json({ error: 'An account with this email already exists.' });
    }

    // Hash the password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Insert user into DB
    const result = await dbQuery.run(
      `INSERT INTO users (email, password, role, tier, subscription_status) VALUES (?, ?, ?, 'free', 'inactive')`,
      [email, hashedPassword, role]
    );

    const userId = result.lastID;

    // Generate JWT Token (includes role for RBAC)
    const token = jwt.sign({ id: userId, email, role, tier: 'free' }, JWT_SECRET, { expiresIn: '30d' });

    res.status(201).json({
      message: 'Account registered successfully.',
      token,
      user: {
        id: userId,
        email,
        role,
        tier: 'free',
        subscription_status: 'inactive',
        subscription_plan: null,
        subscription_current_period_end: null
      }
    });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Server error during registration.' });
  }
});

// 2. User Login
router.post('/login', validate(loginSchema), async (req, res) => {
  const { email, password } = req.body;

  try {
    // Fetch user
    const user = await dbQuery.get('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    // Verify Password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    const session = await buildAuthSession(user);
    res.json({
      message: 'Login successful.',
      ...session
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Server error during login.' });
  }
});

// 2b. Step 1 of OTP-Verified Normal Login: Validate credentials & send 6-digit OTP
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds between OTP requests per user

router.post('/login-otp/request', validate(loginSchema), async (req, res) => {
  const { email, password } = req.body;

  try {
    const user = await dbQuery.get('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    if (user.auth_provider === 'google' && !user.password) {
      return res.status(400).json({ error: 'This account uses Google Sign-In. Please continue with Google.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    // Enforce per-user resend cooldown to prevent OTP spam
    const latestOtp = await dbQuery.get(
      `SELECT created_at FROM auth_otps WHERE user_id = ? ORDER BY id DESC LIMIT 1`,
      [user.id]
    );
    if (latestOtp?.created_at) {
      const raw = latestOtp.created_at;
      const createdMs = raw instanceof Date
        ? raw.getTime()
        : new Date(
            String(raw).includes('T') || String(raw).endsWith('Z')
              ? raw
              : `${String(raw).replace(' ', 'T')}Z`
          ).getTime();
      const elapsedMs = Date.now() - createdMs;
      if (Number.isFinite(elapsedMs) && elapsedMs >= 0 && elapsedMs < OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000);
        return res.status(429).json({
          error: `Please wait ${retryAfterSeconds}s before requesting another verification code.`,
          retryAfterSeconds
        });
      }
    }

    // Invalidate previous unused OTPs for this user
    await dbQuery.run(`UPDATE auth_otps SET used = 1 WHERE user_id = ? AND used = 0`, [user.id]);

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const otpHash = hashOtp(otpCode);
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    await dbQuery.run(
      `INSERT INTO auth_otps (user_id, email, otp_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`,
      [user.id, user.email, otpHash, expiresAt, nowIso]
    );

    const { delivered } = await sendOtpEmail(user.email, otpCode);

    const payload = {
      otpRequired: true,
      email: user.email,
      emailDelivered: delivered,
      resendCooldownSeconds: Math.ceil(OTP_RESEND_COOLDOWN_MS / 1000),
      message: delivered
        ? `A 6-digit verification code has been sent to ${user.email}.`
        : `Verification code generated for ${user.email}.`
    };

    // Only expose devOtp outside production when SMTP is not configured
    if (!delivered && process.env.NODE_ENV !== 'production') {
      payload.devOtp = otpCode;
    }

    res.json(payload);
  } catch (err) {
    console.error('OTP request error:', err);
    res.status(500).json({ error: 'Server error sending verification code.' });
  }
});

// 2c. Step 2 of OTP-Verified Normal Login: Verify 6-digit OTP & issue JWT
router.post('/login-otp/verify', validate(otpVerifySchema), async (req, res) => {
  const { email, otp } = req.body;

  try {
    const user = await dbQuery.get('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) {
      return res.status(400).json({ error: 'Invalid verification request.' });
    }

    const record = await dbQuery.get(
      `SELECT * FROM auth_otps WHERE user_id = ? AND used = 0 ORDER BY id DESC LIMIT 1`,
      [user.id]
    );

    if (!record) {
      return res.status(400).json({ error: 'No active verification code found. Please sign in again.' });
    }

    if (Date.now() > new Date(record.expires_at).getTime()) {
      await dbQuery.run(`UPDATE auth_otps SET used = 1 WHERE id = ?`, [record.id]);
      return res.status(400).json({ error: 'Verification code has expired. Please request a new one.' });
    }

    if (record.attempts >= 5) {
      await dbQuery.run(`UPDATE auth_otps SET used = 1 WHERE id = ?`, [record.id]);
      return res.status(429).json({ error: 'Too many invalid attempts. Please sign in again to get a new code.' });
    }

    const incomingHash = hashOtp(otp);
    const isValid = crypto.timingSafeEqual(
      Buffer.from(incomingHash, 'hex'),
      Buffer.from(record.otp_hash, 'hex')
    );

    if (!isValid) {
      await dbQuery.run(`UPDATE auth_otps SET attempts = attempts + 1 WHERE id = ?`, [record.id]);
      const remaining = Math.max(0, 4 - record.attempts);
      return res.status(400).json({
        error: `Invalid verification code.${remaining > 0 ? ` ${remaining} attempt(s) remaining.` : ''}`
      });
    }

    await dbQuery.run(`UPDATE auth_otps SET used = 1 WHERE id = ?`, [record.id]);

    const session = await buildAuthSession(user);
    res.json({
      message: 'Login successful.',
      ...session
    });
  } catch (err) {
    console.error('OTP verify error:', err);
    res.status(500).json({ error: 'Server error verifying code.' });
  }
});

// 2d. Google OAuth Configuration Status
router.get('/google-config', (_req, res) => {
  const clientId = getGoogleClientId();
  res.json({
    enabled: !!clientId,
    clientId
  });
});

// 2e. Google OAuth Signup / Login (verifies Google Identity Services ID token)
router.post('/google', validate(googleAuthSchema), async (req, res) => {
  const clientId = getGoogleClientId();
  if (!clientId) {
    return res.status(503).json({
      error: 'Google Sign-In is not configured on the server yet. Set GOOGLE_CLIENT_ID in .env.'
    });
  }

  try {
    const client = new OAuth2Client(clientId);
    const ticket = await client.verifyIdToken({
      idToken: req.body.credential,
      audience: clientId
    });
    const payload = ticket.getPayload();

    if (!payload || !payload.email || !payload.email_verified) {
      return res.status(400).json({ error: 'Google account email could not be verified.' });
    }

    const email = payload.email.toLowerCase().trim();
    const googleId = payload.sub;
    const displayName = payload.name || null;

    let user = await dbQuery.get(
      'SELECT * FROM users WHERE google_id = ? OR email = ? LIMIT 1',
      [googleId, email]
    );

    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      // Store an unguessable random hash so NOT NULL password constraint is satisfied
      const randomPasswordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
      const insertRes = await dbQuery.run(
        `INSERT INTO users (email, password, role, tier, subscription_status, google_id, auth_provider)
         VALUES (?, ?, 'patient', 'free', 'inactive', ?, 'google')`,
        [email, randomPasswordHash, googleId]
      );
      const userId = insertRes.lastID;

      if (displayName) {
        try {
          await dbQuery.run(
            `INSERT INTO profiles (user_id, name) VALUES (?, ?)`,
            [userId, displayName]
          );
        } catch {
          // Non-fatal if profile creation fails
        }
      }

      user = await dbQuery.get('SELECT * FROM users WHERE id = ?', [userId]);
    } else if (!user.google_id) {
      // Link existing email account to Google ID
      await dbQuery.run(
        `UPDATE users SET google_id = ? WHERE id = ?`,
        [googleId, user.id]
      );
    }

    const session = await buildAuthSession(user);
    res.status(isNewUser ? 201 : 200).json({
      message: isNewUser ? 'Account created with Google.' : 'Signed in with Google.',
      isNewUser,
      ...session
    });
  } catch (err) {
    console.error('Google OAuth error:', err);
    res.status(401).json({ error: 'Invalid or expired Google Sign-In token.' });
  }
});

// 3. Get Current User info (Session Check)
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const user = await dbQuery.get(
      `SELECT id, email, role, tier, subscription_status, subscription_plan, 
              subscription_id, subscription_current_period_end, created_at 
       FROM users WHERE id = ?`,
      [req.user.id]
    );
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    let tier = user.tier || 'free';
    let subscription_status = user.subscription_status || 'inactive';

    if (tier === 'premium' && user.subscription_current_period_end) {
      const periodEnd = new Date(user.subscription_current_period_end).getTime();
      if (Number.isFinite(periodEnd) && Date.now() > periodEnd) {
        tier = 'free';
        subscription_status = 'expired';
        await dbQuery.run(
          `UPDATE users SET tier = 'free', subscription_status = 'expired' WHERE id = ?`,
          [user.id]
        );
      }
    }

    res.json({
      ...user,
      tier,
      subscription_status
    });
  } catch (err) {
    console.error('Session check error:', err);
    res.status(500).json({ error: 'Server error retrieving session.' });
  }
});

// 4. Delete Account
router.delete('/me', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;

    // Remove user embeddings from RAG vector store
    deleteUserEmbeddings(userId);

    // Remove all user cache entries from Redis
    await invalidateCache(userId, '*');

    // Delete user from SQLite/Postgres.
    // ON DELETE CASCADE on foreign keys handles vitals, glucose, weight, reports, profile, medications, etc.
    await dbQuery.run('DELETE FROM users WHERE id = ?', [userId]);

    res.json({ message: 'Account and all associated data deleted successfully.' });
  } catch (err) {
    console.error('Delete account error:', err);
    res.status(500).json({ error: 'Server error deleting account.' });
  }
});

module.exports = router;
