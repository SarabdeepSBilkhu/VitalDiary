const { z } = require('zod');

const registerSchema = z.object({
  email: z.string().email('Must be a valid email address.').toLowerCase().trim(),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  role: z.enum(['patient']).optional().default('patient')
});

const loginSchema = z.object({
  email: z.string().email('Must be a valid email address.').toLowerCase().trim(),
  password: z.string().min(1, 'Password is required.')
});

const otpVerifySchema = z.object({
  email: z.string().email('Must be a valid email address.').toLowerCase().trim(),
  otp: z.string().trim().regex(/^\d{6}$/, 'Verification code must be 6 digits.')
});

const googleAuthSchema = z.object({
  credential: z.string().min(1, 'Google credential token is required.')
});

module.exports = { registerSchema, loginSchema, otpVerifySchema, googleAuthSchema };
