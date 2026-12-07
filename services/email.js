const nodemailer = require('nodemailer');

let cachedTransporter = null;

/**
 * Creates or returns a cached Nodemailer transporter if SMTP credentials are configured.
 * Supports either custom SMTP_HOST/SMTP_PORT or Gmail (SMTP_USER + SMTP_PASS).
 */
function getTransporter() {
  if (cachedTransporter) return cachedTransporter;

  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const host = (process.env.SMTP_HOST || '').trim();
  const port = parseInt(process.env.SMTP_PORT || '587', 10);

  if (!user || !pass) {
    return null;
  }

  if (host) {
    cachedTransporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass }
    });
  } else {
    cachedTransporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass }
    });
  }

  return cachedTransporter;
}

/**
 * Sends a 6-digit login verification OTP to the user's email.
 * Priority:
 *  1. Brevo HTTPS API (BREVO_API_KEY) — works on Railway Free plan (port 443)
 *  2. Resend HTTPS API (RESEND_API_KEY) — works on Railway Free plan (port 443)
 *  3. Nodemailer SMTP (SMTP_USER + SMTP_PASS) — works locally or on Railway Pro
 *  4. Console fallback in dev/test
 * @returns {Promise<{ delivered: boolean }>}
 */
async function sendOtpEmail(toEmail, otpCode) {
  if (process.env.NODE_ENV === 'test') {
    console.info(`\n[OTP Email Fallback] To: ${toEmail} | Verification Code: ${otpCode} (valid 10 mins)\n`);
    return { delivered: false };
  }

  const fromAddress = (process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@vitaldiary.app').trim();
  const subject = `${otpCode} is your VitalDiary login verification code`;
  const text = `Your VitalDiary login verification code is: ${otpCode}\n\nThis code expires in 10 minutes. If you did not attempt to sign in, please ignore this email or change your password.`;
  const html = `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
        <h2 style="margin: 0 0 12px; color: #111827;">VitalDiary Login Verification</h2>
        <p style="color: #4b5563; font-size: 14px; line-height: 1.5;">
          Enter the following 6-digit verification code to complete your sign in:
        </p>
        <div style="margin: 20px 0; padding: 16px; background: #f3f4f6; border-radius: 8px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #111827;">
          ${otpCode}
        </div>
        <p style="color: #6b7280; font-size: 12px;">
          This code expires in 10 minutes. Never share this code with anyone.
        </p>
      </div>
    `;

  // 1. Brevo HTTPS API (works on Railway Free plan)
  const brevoKey = (process.env.BREVO_API_KEY || '').trim();
  if (brevoKey) {
    const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoKey,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        sender: { name: 'VitalDiary Security', email: fromAddress },
        to: [{ email: toEmail }],
        subject,
        htmlContent: html,
        textContent: text
      })
    });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Brevo API error (${resp.status}): ${errText}`);
    }
    const data = await resp.json().catch(() => ({}));
    console.info(`[Brevo] OTP email accepted for ${toEmail} (from: ${fromAddress}, messageId: ${data.messageId || 'n/a'})`);
    return { delivered: true };
  }

  // 2. Resend HTTPS API (works on Railway Free plan)
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendKey) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: `VitalDiary Security <${fromAddress}>`,
        to: [toEmail],
        subject,
        html,
        text
      })
    });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Resend API error (${resp.status}): ${errText}`);
    }
    return { delivered: true };
  }

  // 3. Nodemailer SMTP (local dev or Railway Pro)
  const transporter = getTransporter();
  if (!transporter) {
    console.info(`\n[OTP Email Fallback] To: ${toEmail} | Verification Code: ${otpCode} (valid 10 mins)\n`);
    return { delivered: false };
  }

  await transporter.sendMail({
    from: `"VitalDiary Security" <${fromAddress}>`,
    to: toEmail,
    subject,
    text,
    html
  });

  return { delivered: true };
}

module.exports = { sendOtpEmail };
