import nodemailer, { type Transporter } from 'nodemailer';
import logger from '../utils/logger';

// ── Transport singleton ───────────────────────────────────────────
// Provider: Resend SMTP (or any SMTP host) via Nodemailer. Configured through
// EMAIL_HOST / EMAIL_PORT / EMAIL_USER / EMAIL_PASS / EMAIL_FROM. When Resend
// (or any SMTP) isn't configured, falls back to an Ethereal test inbox so
// emails can still be previewed in development.

let transporter: Transporter | null = null;

const getTransporter = async (): Promise<Transporter> => {
  if (transporter) return transporter;

  const host = process.env.EMAIL_HOST;

  // No SMTP configured → use Ethereal (fake inbox, dev only)
  if (!host || process.env.NODE_ENV === 'test') {
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host:   'smtp.ethereal.email',
      port:   587,
      secure: false,
      auth:   { user: testAccount.user, pass: testAccount.pass },
    });
    logger.warn('EMAIL: no SMTP configured — using Ethereal test account');
    logger.info(`EMAIL: Preview at https://ethereal.email (user: ${testAccount.user})`);
    return transporter;
  }

  transporter = nodemailer.createTransport({
    host,
    port:   Number(process.env.EMAIL_PORT)   || 465,
    secure: process.env.EMAIL_SECURE === 'true',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });

  return transporter;
};

// ── Shared layout ──────────────────────────────────────────────────

const layout = (bodyHtml: string): string => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body        { font-family: Inter, system-ui, sans-serif; background:#f8fafc; color:#111827; margin:0; padding:40px 20px; }
    .card       { max-width:520px; margin:0 auto; background:#ffffff; border:1px solid #e5e7eb; border-radius:16px; padding:40px; }
    .logo       { font-size:20px; font-weight:700; color:#4f46e5; margin-bottom:32px; }
    h1          { font-size:24px; font-weight:700; color:#111827; margin:0 0 12px; }
    p           { color:#4b5563; line-height:1.6; margin:0 0 16px; }
    .role-badge { display:inline-block; background:#eef2ff; color:#4338ca; border:1px solid #c7d2fe; border-radius:8px; padding:4px 12px; font-size:13px; font-weight:600; text-transform:capitalize; margin-bottom:24px; }
    .btn        { display:block; width:100%; text-align:center; background:#4f46e5; color:#fff !important; text-decoration:none; padding:14px; border-radius:12px; font-weight:600; font-size:15px; margin:24px 0; box-sizing:border-box; }
    .divider    { border:none; border-top:1px solid #e5e7eb; margin:24px 0; }
    .url        { font-size:12px; color:#9ca3af; word-break:break-all; }
    .footer     { font-size:12px; color:#9ca3af; margin-top:24px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo">DataPulse</div>
    ${bodyHtml}
  </div>
</body>
</html>`;

// ── Provider selection ────────────────────────────────────────────
// EMAIL_PROVIDER ∈ smtp | resend | sendgrid. If unset, auto-detects from the
// available API keys, else falls back to SMTP (which itself falls back to an
// Ethereal test inbox when no host is configured). Resend/SendGrid use their
// HTTP APIs directly via fetch — no extra SDK dependency.

type EmailProvider = 'smtp' | 'resend' | 'sendgrid';

export const activeEmailProvider = (): EmailProvider => {
  const explicit = (process.env.EMAIL_PROVIDER || '').toLowerCase();
  if (explicit === 'resend'   && process.env.RESEND_API_KEY)   return 'resend';
  if (explicit === 'sendgrid' && process.env.SENDGRID_API_KEY) return 'sendgrid';
  if (explicit === 'smtp')                                     return 'smtp';
  // Auto-detect when unset
  if (!explicit && process.env.RESEND_API_KEY)   return 'resend';
  if (!explicit && process.env.SENDGRID_API_KEY) return 'sendgrid';
  return 'smtp';
};

/**
 * True only when a REAL email destination is configured — Resend, SendGrid,
 * or a real SMTP host. `activeEmailProvider()` always resolves to *some*
 * provider (it falls back to 'smtp'), but plain SMTP with no EMAIL_HOST
 * silently falls back further to an Ethereal test inbox that never reaches
 * a real person. Callers that need to know "will this email actually
 * arrive?" (e.g. deciding whether to surface an invite link directly in the
 * UI for local dev) should check this instead of activeEmailProvider().
 */
export const isEmailConfigured = (): boolean =>
  !!(process.env.RESEND_API_KEY || process.env.SENDGRID_API_KEY || process.env.EMAIL_HOST);

// ── Generic send ────────────────────────────────────────────────────

export interface EmailAttachment {
  filename:    string;
  content:     Buffer;
  contentType: string;
}

interface SendEmailOptions {
  to:           string;
  subject:      string;
  html:         string;
  text:         string;
  attachments?: EmailAttachment[];
}

const sendViaSmtp = async ({ to, subject, html, text, attachments }: SendEmailOptions, from: string): Promise<void> => {
  const t    = await getTransporter();
  const info = await t.sendMail({
    from, to, subject, html, text,
    attachments: attachments?.map(a => ({ filename: a.filename, content: a.content, contentType: a.contentType })),
  });
  const preview = nodemailer.getTestMessageUrl(info);
  if (preview) logger.info(`EMAIL preview: ${preview}`);
};

const sendViaResend = async ({ to, subject, html, text, attachments }: SendEmailOptions, from: string): Promise<void> => {
  const res = await fetch('https://api.resend.com/emails', {
    method:  'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body:    JSON.stringify({
      from, to, subject, html, text,
      attachments: attachments?.map(a => ({ filename: a.filename, content: a.content.toString('base64') })),
    }),
  });
  if (!res.ok) throw new Error(`Resend API ${res.status}: ${await res.text()}`);
};

const sendViaSendgrid = async ({ to, subject, html, text, attachments }: SendEmailOptions, from: string): Promise<void> => {
  // SendGrid wants the from address without the display-name wrapper.
  const emailOnly = from.match(/<(.+)>/)?.[1] ?? from;
  const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method:  'POST',
    headers: { Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`, 'Content-Type': 'application/json' },
    body:    JSON.stringify({
      personalizations: [{ to: [{ email: to }] }],
      from:    { email: emailOnly },
      subject,
      content: [{ type: 'text/plain', value: text }, { type: 'text/html', value: html }],
      attachments: attachments?.map(a => ({
        content: a.content.toString('base64'), filename: a.filename, type: a.contentType, disposition: 'attachment',
      })),
    }),
  });
  if (!res.ok) throw new Error(`SendGrid API ${res.status}: ${await res.text()}`);
};

/** Low-level sender shared by every templated email below. Never throws —
 *  email failures are logged and swallowed so they never break the calling
 *  request (registration, invite, password reset, login alerts, etc). */
const sendEmail = async (opts: SendEmailOptions): Promise<void> => {
  const from     = process.env.EMAIL_FROM || 'DataPulse <noreply@datapulse.app>';
  const provider = activeEmailProvider();

  try {
    if      (provider === 'resend')   await sendViaResend(opts, from);
    else if (provider === 'sendgrid') await sendViaSendgrid(opts, from);
    else                              await sendViaSmtp(opts, from);

    logger.info(`Email sent to ${opts.to} via ${provider}: ${opts.subject}`);
  } catch (err) {
    logger.error('Failed to send email:', { err, to: opts.to, subject: opts.subject, provider });
  }
};

// ── Team invitation ───────────────────────────────────────────────

interface InviteEmailOptions {
  to:          string;
  inviterName: string;
  tenantName:  string;
  role:        string;
  acceptUrl:   string;
  expiresAt:   Date;
}

export const sendInviteEmail = (opts: InviteEmailOptions): Promise<void> =>
  sendEmail({
    to:      opts.to,
    subject: `${opts.inviterName} invited you to ${opts.tenantName} on DataPulse`,
    html: layout(`
      <h1>You've been invited</h1>
      <p><strong style="color:#111827">${opts.inviterName}</strong> has invited you to join
        <strong style="color:#111827">${opts.tenantName}</strong> on DataPulse.</p>
      <span class="role-badge">${opts.role}</span>
      <a href="${opts.acceptUrl}" class="btn">Accept Invitation</a>
      <hr class="divider">
      <p class="url">Or copy this link:<br>${opts.acceptUrl}</p>
      <p class="footer">This invite expires ${opts.expiresAt.toDateString()}. If you did not expect this email, you can ignore it.</p>
    `),
    text: `You've been invited to ${opts.tenantName} as ${opts.role}.\nAccept here: ${opts.acceptUrl}\nExpires: ${opts.expiresAt.toDateString()}`,
  });

// ── Welcome email (sent right after registration) ─────────────────

interface WelcomeEmailOptions {
  to:          string;
  fullName:    string;
  tenantName:  string;
}

export const sendWelcomeEmail = (opts: WelcomeEmailOptions): Promise<void> =>
  sendEmail({
    to:      opts.to,
    subject: `Welcome to DataPulse, ${opts.fullName.split(' ')[0]}!`,
    html: layout(`
      <h1>Welcome to DataPulse 👋</h1>
      <p>Hi ${opts.fullName.split(' ')[0]}, your workspace <strong style="color:#111827">${opts.tenantName}</strong> is ready.</p>
      <p>Upload a CSV to get your first AI-generated insights, or invite teammates to collaborate.</p>
      <a href="${process.env.CLIENT_URL || 'http://localhost:3000'}/dashboard" class="btn">Go to Dashboard</a>
      <p class="footer">Need help? Just reply to this email.</p>
    `),
    text: `Welcome to DataPulse, ${opts.fullName}! Your workspace "${opts.tenantName}" is ready. Go to ${process.env.CLIENT_URL || 'http://localhost:3000'}/dashboard to get started.`,
  });

// ── Password reset ──────────────────────────────────────────────────

interface PasswordResetEmailOptions {
  to:        string;
  fullName:  string;
  resetUrl:  string;
  expiresAt: Date;
}

export const sendPasswordResetEmail = (opts: PasswordResetEmailOptions): Promise<void> =>
  sendEmail({
    to:      opts.to,
    subject: 'Reset your DataPulse password',
    html: layout(`
      <h1>Reset your password</h1>
      <p>Hi ${opts.fullName.split(' ')[0]}, we received a request to reset your password. This link expires in 1 hour.</p>
      <a href="${opts.resetUrl}" class="btn">Reset Password</a>
      <hr class="divider">
      <p class="url">Or copy this link:<br>${opts.resetUrl}</p>
      <p class="footer">If you didn't request this, you can safely ignore this email — your password will not change.</p>
    `),
    text: `Reset your DataPulse password: ${opts.resetUrl}\nThis link expires ${opts.expiresAt.toLocaleString()}. If you didn't request this, ignore this email.`,
  });

// ── Email verification ───────────────────────────────────────────────

interface VerificationEmailOptions {
  to:        string;
  fullName:  string;
  verifyUrl: string;
}

export const sendVerificationEmail = (opts: VerificationEmailOptions): Promise<void> =>
  sendEmail({
    to:      opts.to,
    subject: 'Verify your DataPulse email address',
    html: layout(`
      <h1>Verify your email</h1>
      <p>Hi ${opts.fullName.split(' ')[0]}, please confirm this is your email address to finish setting up your account.</p>
      <a href="${opts.verifyUrl}" class="btn">Verify Email</a>
      <hr class="divider">
      <p class="url">Or copy this link:<br>${opts.verifyUrl}</p>
    `),
    text: `Verify your DataPulse email: ${opts.verifyUrl}`,
  });

const clientUrl = () => process.env.CLIENT_URL || 'http://localhost:3000';
const firstName = (name: string) => name.split(' ')[0];

// ── Report ready ──────────────────────────────────────────────────

interface ReportReadyEmailOptions {
  to:        string;
  fullName:  string;
  title:     string;
  insights:  number;
  anomalies: number;
  reportId:  string;
}

export const sendReportReadyEmail = (opts: ReportReadyEmailOptions): Promise<void> =>
  sendEmail({
    to:      opts.to,
    subject: `Your report is ready — ${opts.title}`,
    html: layout(`
      <h1>Your analysis is ready 📊</h1>
      <p>Hi ${firstName(opts.fullName)}, DataPulse finished analyzing <strong style="color:#111827">${opts.title}</strong>.</p>
      <p>We found <strong style="color:#111827">${opts.insights} insight${opts.insights === 1 ? '' : 's'}</strong>
         and <strong style="color:#111827">${opts.anomalies} anomal${opts.anomalies === 1 ? 'y' : 'ies'}</strong>.</p>
      <a href="${clientUrl()}/analytics/reports/${opts.reportId}" class="btn">View Report</a>
      <p class="footer">You're receiving this because you generated a report.</p>
    `),
    text: `Your report "${opts.title}" is ready — ${opts.insights} insights, ${opts.anomalies} anomalies. View: ${clientUrl()}/analytics/reports/${opts.reportId}`,
  });

// ── New sign-in (login alert) ─────────────────────────────────────

interface LoginAlertEmailOptions {
  to:       string;
  fullName: string;
  browser:  string;
  os:       string;
  ip:       string;
  location: string;
  when:     Date;
}

export const sendLoginAlertEmail = (opts: LoginAlertEmailOptions): Promise<void> =>
  sendEmail({
    to:      opts.to,
    subject: 'New sign-in to your DataPulse account',
    html: layout(`
      <h1>New sign-in detected</h1>
      <p>Hi ${firstName(opts.fullName)}, your account was just accessed from a new device:</p>
      <p style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;padding:16px;color:#111827">
        <strong>${opts.browser}</strong> on <strong>${opts.os}</strong><br>
        ${opts.ip}${opts.location && opts.location !== 'Unknown' ? ` · ${opts.location}` : ''}<br>
        <span style="color:#6b7280">${opts.when.toUTCString()}</span>
      </p>
      <p>If this was you, no action is needed. If you don't recognise this, secure your account:</p>
      <a href="${clientUrl()}/settings" class="btn">Review Active Sessions</a>
      <p class="footer">Tip: you can change your password and enable two-factor authentication in Settings → Security.</p>
    `),
    text: `New sign-in to DataPulse: ${opts.browser} on ${opts.os}, ${opts.ip} ${opts.location}, ${opts.when.toUTCString()}. If this wasn't you, review your sessions at ${clientUrl()}/settings`,
  });

// ── Security alert (password change, 2FA toggled, etc.) ───────────

interface SecurityAlertEmailOptions {
  to:       string;
  fullName: string;
  event:    string;   // human-readable, e.g. "Your password was changed"
  detail?:  string;
}

export const sendSecurityAlertEmail = (opts: SecurityAlertEmailOptions): Promise<void> =>
  sendEmail({
    to:      opts.to,
    subject: `Security alert — ${opts.event}`,
    html: layout(`
      <h1>Security update</h1>
      <p>Hi ${firstName(opts.fullName)}, this is a confirmation that a security change was made to your account:</p>
      <p style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:16px;color:#991b1b;font-weight:600">
        ${opts.event}
      </p>
      ${opts.detail ? `<p>${opts.detail}</p>` : ''}
      <p>If you made this change, you can ignore this email. If not, reset your password immediately and review your active sessions.</p>
      <a href="${clientUrl()}/settings" class="btn">Go to Security Settings</a>
    `),
    text: `Security alert — ${opts.event}. ${opts.detail ?? ''} If this wasn't you, secure your account at ${clientUrl()}/settings`,
  });

// ── Subscription / billing ────────────────────────────────────────

interface SubscriptionEmailOptions {
  to:        string;
  fullName:  string;
  heading:   string;   // e.g. "You're now on the Pro plan"
  message:   string;
}

export const sendSubscriptionEmail = (opts: SubscriptionEmailOptions): Promise<void> =>
  sendEmail({
    to:      opts.to,
    subject: opts.heading,
    html: layout(`
      <h1>${opts.heading}</h1>
      <p>Hi ${firstName(opts.fullName)}, ${opts.message}</p>
      <a href="${clientUrl()}/billing" class="btn">Manage Billing</a>
      <p class="footer">Questions about your plan? Just reply to this email.</p>
    `),
    text: `${opts.heading}\n${opts.message}\nManage billing: ${clientUrl()}/billing`,
  });

// ── Scheduled report delivery (with export attachments) ───────────

interface ScheduledReportEmailOptions {
  to:          string;
  scheduleName: string;
  reportTitle: string;
  frequency:   string;
  reportId:    string;
  attachments: EmailAttachment[];
}

export const sendScheduledReportEmail = (opts: ScheduledReportEmailOptions): Promise<void> =>
  sendEmail({
    to:          opts.to,
    subject:     `${opts.scheduleName} — your ${opts.frequency} report`,
    attachments: opts.attachments,
    html: layout(`
      <h1>Your scheduled report is ready 📈</h1>
      <p>This is your <strong>${opts.frequency}</strong> delivery of <strong style="color:#111827">${opts.reportTitle}</strong>.</p>
      <p>The full report is attached in ${opts.attachments.length} format${opts.attachments.length === 1 ? '' : 's'}. You can also view it live in DataPulse.</p>
      <a href="${clientUrl()}/analytics/reports/${opts.reportId}" class="btn">Open in DataPulse</a>
      <p class="footer">You're receiving this because a scheduled report ("${opts.scheduleName}") was set up for your workspace. Manage schedules in Analytics → Schedules.</p>
    `),
    text: `Your ${opts.frequency} report "${opts.reportTitle}" is attached. View it live: ${clientUrl()}/analytics/reports/${opts.reportId}`,
  });
