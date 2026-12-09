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
 * Builds branded HTML and plain-text templates for VitalDiary login OTP emails.
 */
function buildOtpEmailTemplate(toEmail, otpCode) {
  const year = new Date().getFullYear();
  const appUrl = (process.env.PUBLIC_APP_URL || 'https://vitaldiary.app').replace(/\/$/, '');

  const text = [
    'VitalDiary — Login Verification',
    '================================',
    '',
    `A sign-in was requested for your VitalDiary account (${toEmail}).`,
    '',
    `Your 6-digit verification code: ${otpCode}`,
    '',
    'This code expires in 10 minutes.',
    '',
    'Security Notice:',
    '- Never share this code with anyone. VitalDiary will never ask you for it.',
    '- If you did not attempt to sign in, you can safely ignore this email or change your password.',
    '',
    `VitalDiary • ${appUrl}`
  ].join('\n');

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>VitalDiary Verification Code</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 8px 24px rgba(15,23,42,0.08);">
          
          <!-- Branded Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#090d16 0%,#111827 100%);padding:28px 32px;text-align:center;border-bottom:3px solid #00a2ff;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center">
                <tr>
                  <td style="vertical-align:middle;padding-right:10px;">
                    <div style="width:36px;height:36px;border-radius:10px;background:linear-gradient(135deg,#00a2ff,#009cf6);text-align:center;line-height:36px;font-size:18px;color:#ffffff;font-weight:700;">
                      ♥
                    </div>
                  </td>
                  <td style="vertical-align:middle;text-align:left;">
                    <span style="font-size:22px;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">Vital<span style="color:#99daff;">Diary</span></span>
                  </td>
                </tr>
              </table>
              <p style="margin:8px 0 0;font-size:12px;color:#94a3b8;letter-spacing:0.03em;">
                Personal Health Intelligence &amp; Clinical Tracking
              </p>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:32px 32px 24px;">
              <h1 style="margin:0 0 10px;font-size:20px;font-weight:700;color:#0f172a;">
                Verify your sign-in
              </h1>
              <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#475569;">
                We received a login request for <strong style="color:#0f172a;">${toEmail}</strong>. Enter the 6-digit verification code below to access your health diary:
              </p>

              <!-- OTP Code Box -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;">
                <tr>
                  <td align="center" style="background-color:#f0f9ff;border:1.5px solid #7dd3fc;border-radius:12px;padding:20px 16px;">
                    <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;color:#0284c7;margin-bottom:8px;">
                      Verification Code
                    </div>
                    <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:34px;font-weight:800;letter-spacing:10px;color:#0f172a;line-height:1.2;padding-left:10px;">
                      ${otpCode}
                    </div>
                    <div style="margin-top:10px;font-size:12px;color:#0369a1;font-weight:500;">
                      Valid for 10 minutes
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Security Notice -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="background-color:#f8fafc;border-left:3px solid #00a2ff;border-radius:6px;padding:12px 14px;">
                    <p style="margin:0;font-size:12px;line-height:1.55;color:#475569;">
                      <strong style="color:#0f172a;">Security tip:</strong> Never share this code with anyone — VitalDiary will never ask for it by phone, chat, or email. If you didn't try to sign in, you can safely ignore this message.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#f8fafc;padding:18px 32px;border-top:1px solid #e2e8f0;text-align:center;">
              <p style="margin:0 0 6px;font-size:12px;color:#64748b;">
                Sent by <strong style="color:#334155;">VitalDiary Security</strong> •
                <a href="${appUrl}" style="color:#0284c7;text-decoration:none;">vitaldiary.app</a>
              </p>
              <p style="margin:0;font-size:11px;color:#94a3b8;">
                &copy; ${year} VitalDiary. All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  return { text, html };
}

/**
 * Sends a 6-digit login verification OTP to the user's email.
 * Priority:
 *  1. Brevo HTTPS API (BREVO_API_KEY) — works on Railway Free/Hobby plan (port 443)
 *  2. Resend HTTPS API (RESEND_API_KEY) — works on Railway Free/Hobby plan (port 443)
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
  const subject = `${otpCode} is your VitalDiary verification code`;
  const { text, html } = buildOtpEmailTemplate(toEmail, otpCode);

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
