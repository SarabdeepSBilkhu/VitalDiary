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
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function buildOtpEmailTemplate(toEmail, otpCode) {
  const year = new Date().getFullYear();
  const appUrl = (process.env.PUBLIC_APP_URL || 'https://vitaldiary.app').replace(/\/$/, '');
  const safeEmail = escapeHtml(toEmail);
  const safeOtpCode = escapeHtml(otpCode);
  const safeAppUrl = escapeHtml(appUrl);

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
<body style="margin:0;padding:0;background-color:#050505;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;font-size:1px;color:#050505;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">
    Your VitalDiary sign-in code expires in 10 minutes.
  </div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#050505;padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;background-color:#121212;border-radius:18px;overflow:hidden;border:1px solid #292929;">
          
          <!-- Branded Header -->
          <tr>
            <td style="background-color:#0b0d10;background-image:linear-gradient(135deg,#090909 0%,#171b20 100%);padding:28px 24px 24px;text-align:center;border-bottom:2px solid #99daff;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center">
                <tr>
                  <td style="vertical-align:middle;padding-right:10px;">
                    <img src="${safeAppUrl}/logoEmail.png" alt="VitalDiary" width="38" height="38" style="display:block;width:38px;height:38px;border-radius:11px;border:0;outline:none;text-decoration:none;" />
                  </td>
                  <td style="vertical-align:middle;text-align:left;">
                    <span style="font-size:24px;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">Vital<span style="color:#99daff;">Diary</span></span>
                  </td>
                </tr>
              </table>
              <p style="margin:9px 0 0;font-size:12px;color:#a6adb7;letter-spacing:0.02em;">
                Digital health diary &amp; wellness platform
              </p>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:30px 30px 28px;">
              <div style="display:inline-block;margin:0 0 12px;padding:5px 9px;border:1px solid #28485a;border-radius:999px;background-color:#15212a;color:#99daff;font-size:10px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;">
                Secure sign-in
              </div>
              <h1 style="margin:0 0 10px;font-size:23px;line-height:1.3;font-weight:700;color:#ffffff;">
                Your verification code
              </h1>
              <p style="margin:0 0 22px;font-size:14px;line-height:1.7;color:#b4b4b4;">
                We received a sign-in request for <strong style="color:#ffffff;">${safeEmail}</strong>. Enter this one-time code to continue:
              </p>

              <!-- OTP Code Box -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px;">
                <tr>
                  <td align="center" style="background-color:#0b0d10;border:1px solid #294c5e;border-radius:14px;padding:22px 14px;">
                    <p style="margin:0 0 9px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.14em;color:#a6adb7;">
                      One-time passcode
                    </p>
                    <p style="margin:0;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:34px;font-weight:800;letter-spacing:8px;color:#99daff;line-height:1.25;padding-left:8px;">
                      ${safeOtpCode}
                    </p>
                    <p style="margin:10px 0 0;font-size:12px;color:#b4b4b4;">
                      Expires in <strong style="color:#ffffff;">10 minutes</strong>
                    </p>
                  </td>
                </tr>
              </table>

              <!-- Security Notice -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="background-color:#1a1a1a;border-left:3px solid #99daff;border-radius:8px;padding:13px 15px;">
                    <p style="margin:0;font-size:12px;line-height:1.65;color:#b4b4b4;">
                      <strong style="color:#ffffff;">Keep your account safe.</strong> Never share this code with anyone. VitalDiary will never ask for it by phone, chat, or email. If you didn't try to sign in, you can safely ignore this message.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#0b0d10;padding:18px 24px;border-top:1px solid #292929;text-align:center;">
              <p style="margin:0 0 7px;font-size:12px;color:#8a8f98;">
                Sent by <strong style="color:#d6d9de;">VitalDiary Security</strong> ·
                <a href="${safeAppUrl}" style="color:#99daff;text-decoration:none;">vitaldiary.app</a>
              </p>
              <p style="margin:0;font-size:11px;color:#717780;">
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
 * Shared email delivery transport:
 *  1. Brevo HTTPS API (BREVO_API_KEY) — works on Railway Free/Hobby plan (port 443)
 *  2. Resend HTTPS API (RESEND_API_KEY) — works on Railway Free/Hobby plan (port 443)
 *  3. Nodemailer SMTP (SMTP_USER + SMTP_PASS) — works locally or on Railway Pro
 *  4. Console fallback in dev/test
 */
async function deliverEmail({ to, subject, text, html, senderName = 'VitalDiary', logTag = 'Email' }) {
  if (process.env.NODE_ENV === 'test') {
    console.info(`[${logTag} Test Fallback] To: ${to} | Subject: ${subject}`);
    return { delivered: false };
  }

  const fromAddress = (process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@vitaldiary.app').trim();

  // 1. Brevo HTTPS API (works on Railway Free/Hobby plan)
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
        sender: { name: senderName, email: fromAddress },
        to: [{ email: to }],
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
    console.info(`[Brevo] ${logTag} accepted for ${to} (from: ${fromAddress}, messageId: ${data.messageId || 'n/a'})`);
    return { delivered: true };
  }

  // 2. Resend HTTPS API (works on Railway Free/Hobby plan)
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendKey) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: `${senderName} <${fromAddress}>`,
        to: [to],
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
    console.info(`[${logTag} Fallback] To: ${to} | Subject: ${subject}`);
    return { delivered: false };
  }

  await transporter.sendMail({
    from: `"${senderName}" <${fromAddress}>`,
    to,
    subject,
    text,
    html
  });

  return { delivered: true };
}

/**
 * Sends a 6-digit login verification OTP to the user's email.
 * @returns {Promise<{ delivered: boolean }>}
 */
async function sendOtpEmail(toEmail, otpCode) {
  if (process.env.NODE_ENV === 'test') {
    console.info(`\n[OTP Email Fallback] To: ${toEmail} | Verification Code: ${otpCode} (valid 10 mins)\n`);
    return { delivered: false };
  }

  const subject = `${otpCode} is your VitalDiary verification code`;
  const { text, html } = buildOtpEmailTemplate(toEmail, otpCode);

  return deliverEmail({
    to: toEmail,
    subject,
    text,
    html,
    senderName: 'VitalDiary Security',
    logTag: 'OTP email'
  });
}

/**
 * Sends a branded payment confirmation & receipt email when a Pro/Premium subscription is paid.
 */
async function sendSubscriptionReceiptEmail({ toEmail, planName, amountINR, paymentId, gateway, periodEnd }) {
  if (!toEmail) return { delivered: false };

  const year = new Date().getFullYear();
  const appUrl = (process.env.PUBLIC_APP_URL || 'https://vitaldiary.app').replace(/\/$/, '');
  const formattedEnd = periodEnd
    ? new Date(periodEnd).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })
    : 'Active';
  const formattedAmount = amountINR != null ? `₹${Number(amountINR).toLocaleString('en-IN')}` : 'Paid';
  const gatewayLabel = gateway || 'Online Payment';

  const subject = `Payment Confirmed — ${planName} | VitalDiary`;

  const text = [
    'VitalDiary — Payment Confirmation',
    '=================================',
    '',
    `Thank you for upgrading to ${planName}!`,
    '',
    `Account: ${toEmail}`,
    `Plan: ${planName}`,
    `Amount Paid: ${formattedAmount}`,
    `Payment / Subscription ID: ${paymentId || 'N/A'}`,
    `Gateway: ${gatewayLabel}`,
    `Active Until: ${formattedEnd}`,
    '',
    `Open VitalDiary: ${appUrl}`,
    '',
    `VitalDiary • ${appUrl}`
  ].join('\n');

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>VitalDiary Payment Receipt</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 8px 24px rgba(15,23,42,0.08);">
          
          <!-- Branded Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#090d16 0%,#111827 100%);padding:28px 32px;text-align:center;border-bottom:3px solid #22c55e;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center">
                <tr>
                  <td style="vertical-align:middle;padding-right:10px;">
                    <img src="${appUrl}/logoEmail.png" alt="VitalDiary" width="36" height="36" style="display:block;width:36px;height:36px;border-radius:10px;border:0;outline:none;text-decoration:none;" />
                  </td>
                  <td style="vertical-align:middle;text-align:left;">
                    <span style="font-size:24px;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">Vital<span style="color:#99daff;">Diary</span></span>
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
              <div style="display:inline-block;background-color:#dcfce7;color:#15803d;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;padding:4px 10px;border-radius:99px;margin-bottom:12px;">
                Payment Confirmed
              </div>
              <h1 style="margin:0 0 10px;font-size:20px;font-weight:700;color:#0f172a;">
                Welcome to VitalDiary Premium
              </h1>
              <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#475569;">
                Thank you for your payment! Your <strong style="color:#0f172a;">${planName}</strong> subscription is now active for <strong style="color:#0f172a;">${toEmail}</strong>.
              </p>

              <!-- Receipt Details Table -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;margin:0 0 24px;">
                <tr>
                  <td style="padding:14px 18px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Plan</td>
                  <td align="right" style="padding:14px 18px;border-bottom:1px solid #e2e8f0;font-size:13px;font-weight:600;color:#0f172a;">${planName}</td>
                </tr>
                <tr>
                  <td style="padding:14px 18px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Amount Paid</td>
                  <td align="right" style="padding:14px 18px;border-bottom:1px solid #e2e8f0;font-size:14px;font-weight:700;color:#15803d;">${formattedAmount}</td>
                </tr>
                <tr>
                  <td style="padding:14px 18px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Payment Method</td>
                  <td align="right" style="padding:14px 18px;border-bottom:1px solid #e2e8f0;font-size:13px;font-weight:600;color:#0f172a;">${gatewayLabel}</td>
                </tr>
                <tr>
                  <td style="padding:14px 18px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Reference ID</td>
                  <td align="right" style="padding:14px 18px;border-bottom:1px solid #e2e8f0;font-size:12px;font-family:monospace;color:#334155;">${paymentId || 'N/A'}</td>
                </tr>
                <tr>
                  <td style="padding:14px 18px;font-size:13px;color:#64748b;">Active Until</td>
                  <td align="right" style="padding:14px 18px;font-size:13px;font-weight:600;color:#0f172a;">${formattedEnd}</td>
                </tr>
              </table>

              <!-- CTA Button -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="center">
                    <a href="${appUrl}" style="display:inline-block;background:linear-gradient(135deg,#00a2ff,#009cf6);color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:12px 28px;border-radius:10px;">
                      Open VitalDiary
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#f8fafc;padding:18px 32px;border-top:1px solid #e2e8f0;text-align:center;">
              <p style="margin:0 0 6px;font-size:12px;color:#64748b;">
                Sent by <strong style="color:#334155;">VitalDiary Billing</strong> •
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

  return deliverEmail({
    to: toEmail,
    subject,
    text,
    html,
    senderName: 'VitalDiary Billing',
    logTag: 'Subscription receipt'
  });
}

module.exports = { sendOtpEmail, sendSubscriptionReceiptEmail };
