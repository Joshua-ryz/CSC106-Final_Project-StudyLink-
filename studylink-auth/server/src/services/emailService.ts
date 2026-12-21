/**
 * Email Service
 * Single abstraction for all outgoing email (currently: password reset).
 *
 * Providers:
 *  - 'brevo'  : HTTPS REST API (https://api.brevo.com). Works on Render free plan
 *               (port 443). Requires BREVO_API_KEY and a verified sender in Brevo.
 *  - 'smtp'   : nodemailer + Gmail SMTP (App Password). Works locally; NOT on Render
 *               free/starter plans (outbound ports 25/465/587 are blocked).
 *  - 'console': development-only fallback that logs the message instead of sending.
 *               Refused in production.
 *
 * Provider selection (EMAIL_PROVIDER):
 *  - 'auto' (default): brevo if BREVO_API_KEY set, else smtp if SMTP_USER+SMTP_PASS
 *    set, else console. In production, 'auto' never falls back to smtp/console —
 *    a missing BREVO_API_KEY raises a clear configuration error instead.
 *  - 'brevo' | 'smtp' | 'console': explicit override (honored in all environments).
 *
 * SECURITY: never log passwords or reset tokens. The reset URL contains the token,
 * so it is only ever printed by the 'console' provider, which cannot run in production.
 */

import { env, isProduction } from '../config/env'

export type EmailProviderName = 'brevo' | 'smtp' | 'console'

export class EmailConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EmailConfigError'
  }
}

export class EmailSendError extends Error {
  constructor(
    message: string,
    public provider: EmailProviderName,
    public detail?: string
  ) {
    super(message)
    this.name = 'EmailSendError'
  }
}

export interface SendEmailOptions {
  to: string
  subject: string
  html: string
  text: string
}

export interface SendEmailResult {
  provider: EmailProviderName
  messageId?: string
}

/* ------------------------------------------------------------------ */
/* Provider resolution                                                 */
/* ------------------------------------------------------------------ */

export function resolveProvider(): EmailProviderName {
  const explicit = (env.email.provider || 'auto').toLowerCase()

  if (explicit === 'brevo' || explicit === 'smtp' || explicit === 'console') {
    return explicit
  }

  // 'auto'
  if (env.email.brevoApiKey) return 'brevo'
  if (env.smtp.user && env.smtp.pass) return 'smtp'

  if (isProduction) {
    // Refuse to silently "succeed" without sending in production.
    throw new EmailConfigError(
      'No email provider configured for production. Set BREVO_API_KEY (recommended) ' +
        'or explicitly set EMAIL_PROVIDER=smtp. (Render free plan blocks SMTP ports ' +
        '25/465/587, so Brevo over HTTPS is required there.)'
    )
  }

  return 'console'
}

/* ------------------------------------------------------------------ */
/* Providers                                                           */
/* ------------------------------------------------------------------ */

async function sendViaBrevo(opts: SendEmailOptions): Promise<SendEmailResult> {
  if (!env.email.brevoApiKey) {
    throw new EmailConfigError('BREVO_API_KEY is not set')
  }
  if (typeof fetch !== 'function') {
    throw new EmailConfigError('Global fetch is unavailable — Node.js 18+ is required for the Brevo provider')
  }

  const fromEmail = env.email.fromEmail || env.smtp.user
  if (!fromEmail) {
    throw new EmailConfigError('Sender email is not set (EMAIL_FROM_EMAIL / EMAIL_FROM / SMTP_USER)')
  }

  let response: Response
  try {
    response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.email.brevoApiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: env.email.fromName, email: fromEmail },
        to: [{ email: opts.to }],
        subject: opts.subject,
        htmlContent: opts.html,
        textContent: opts.text,
      }),
    })
  } catch (err) {
    throw new EmailSendError(
      'Brevo API request failed (network error)',
      'brevo',
      err instanceof Error ? err.message : String(err)
    )
  }

  if (!response.ok) {
    let detail = `HTTP ${response.status}`
    try {
      const body = (await response.json()) as { message?: string; code?: string }
      if (body.message) detail += ` — ${body.message}`
      if (body.code) detail += ` (code: ${body.code})`
    } catch {
      /* ignore body parse errors */
    }
    throw new EmailSendError('Brevo API rejected the email', 'brevo', detail)
  }

  const body = (await response.json().catch(() => ({}))) as { messageId?: string }
  return { provider: 'brevo', messageId: body.messageId }
}

async function sendViaSmtp(opts: SendEmailOptions): Promise<SendEmailResult> {
  // Lazy import so environments that never use SMTP (Render + Brevo) don't
  // need nodemailer to be functional — but it is a declared dependency, so
  // this import resolves everywhere it is installed.
  const nodemailer = (await import('nodemailer')).default

  const { host, port, user, pass } = env.smtp
  if (!user || !pass) {
    throw new EmailConfigError('SMTP_USER / SMTP_PASS are not set')
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465, // 465 = implicit TLS; 587 = STARTTLS (requireTLS below)
    requireTLS: port === 587,
    auth: { user, pass },
    // Fail fast instead of hanging when outbound SMTP is blocked (e.g. Render).
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  })

  try {
    const info = await transporter.sendMail({
      from: `"${env.email.fromName}" <${env.email.fromEmail || user}>`,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
    })
    return { provider: 'smtp', messageId: info.messageId }
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    throw new EmailSendError('SMTP send failed', 'smtp', detail)
  }
}

function sendViaConsole(opts: SendEmailOptions): SendEmailResult {
  if (isProduction) {
    throw new EmailConfigError(
      'EMAIL_PROVIDER=console is not allowed in production — configure BREVO_API_KEY'
    )
  }
  // Development convenience: print the message so the flow can be tested
  // without a real mailbox. The console provider never runs in production,
  // so no token can ever reach the Render logs this way.
  console.log('─'.repeat(72))
  console.log('[Email][DEV-ONLY console provider] Email not actually sent.')
  console.log(`  To:      ${opts.to}`)
  console.log(`  Subject: ${opts.subject}`)
  console.log(`  Body (text):\n${opts.text}`)
  console.log('─'.repeat(72))
  return { provider: 'console' }
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

export async function sendEmail(opts: SendEmailOptions): Promise<SendEmailResult> {
  const provider = resolveProvider()

  switch (provider) {
    case 'brevo':
      return sendViaBrevo(opts)
    case 'smtp':
      return sendViaSmtp(opts)
    case 'console':
      return sendViaConsole(opts)
  }
}

/**
 * Password reset email: clean HTML + plain-text fallback, StudyLink branding,
 * button + plain link, expiry note, and ignore-if-unexpected notice.
 */
export async function sendPasswordResetEmail(options: {
  to: string
  resetUrl: string
  displayName?: string | null
}): Promise<SendEmailResult> {
  const greetingName = options.displayName?.trim()
  const subject = 'Reset your StudyLink password'
  // Informational only — the real TTL is applied where the token is created (auth route).
  const expiresInMinutes = env.email.resetTokenTtlMinutes

  const html = buildResetEmailHtml({
    to: options.to,
    resetUrl: options.resetUrl,
    greetingName,
    expiresInMinutes,
  })

  const text = [
    'StudyLink — Password Reset',
    '',
    greetingName ? `Hi ${greetingName},` : 'Hi,',
    '',
    'We received a request to reset the password for your StudyLink account.',
    `Click the link below (or paste it into your browser) to choose a new password:`,
    '',
    options.resetUrl,
    '',
    `This link can be used once and expires in ${expiresInMinutes} minutes.`,
    '',
    "If you didn't request this, you can safely ignore this email — your password",
    'will not be changed.',
    '',
    '— The StudyLink Team',
  ].join('\n')

  return sendEmail({ to: options.to, subject, html, text })
}

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function buildResetEmailHtml(params: {
  to: string
  resetUrl: string
  greetingName?: string | null
  expiresInMinutes: number
}): string {
  const { resetUrl, greetingName, expiresInMinutes } = params
  const safeUrl = escapeHtml(resetUrl)
  const nameLine = greetingName ? `Hi ${escapeHtml(greetingName)},` : 'Hi,'

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset your StudyLink password</title>
</head>
<body style="margin:0;padding:0;background-color:#0B0D12;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#0B0D12;padding:32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background-color:#171B25;border:1px solid #2A3040;border-radius:16px;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td style="padding:28px 32px 0 32px;text-align:center;">
              <div style="display:inline-block;background:linear-gradient(135deg,#7775F5,#5C8DFF);border-radius:12px;padding:10px 14px;">
                <span style="color:#ffffff;font-size:20px;font-weight:700;letter-spacing:0.5px;">StudyLink</span>
              </div>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:24px 32px 8px 32px;">
              <h1 style="margin:0 0 12px 0;color:#F5F6FA;font-size:22px;font-weight:700;text-align:center;">Reset your password</h1>
              <p style="margin:0 0 8px 0;color:#9CA3B4;font-size:15px;line-height:1.6;text-align:center;">${nameLine}</p>
              <p style="margin:0 0 24px 0;color:#9CA3B4;font-size:15px;line-height:1.6;text-align:center;">
                We received a request to reset the password for your StudyLink account.
                Click the button below to choose a new password.
              </p>
            </td>
          </tr>
          <!-- Button -->
          <tr>
            <td align="center" style="padding:0 32px 8px 32px;">
              <a href="${safeUrl}" style="display:inline-block;background-color:#7775F5;color:#ffffff;text-decoration:none;font-size:16px;font-weight:600;padding:14px 36px;border-radius:12px;">Reset Password</a>
            </td>
          </tr>
          <!-- Plain link fallback -->
          <tr>
            <td style="padding:16px 32px 0 32px;">
              <p style="margin:0 0 6px 0;color:#9CA3B4;font-size:13px;line-height:1.5;">
                Button not working? Copy and paste this link into your browser:
              </p>
              <p style="margin:0 0 20px 0;word-break:break-all;">
                <a href="${safeUrl}" style="color:#5C8DFF;font-size:13px;line-height:1.5;text-decoration:underline;">${safeUrl}</a>
              </p>
            </td>
          </tr>
          <!-- Expiry / ignore notice -->
          <tr>
            <td style="padding:0 32px 28px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#202532;border:1px solid #2A3040;border-radius:12px;">
                <tr>
                  <td style="padding:14px 16px;">
                    <p style="margin:0;color:#9CA3B4;font-size:13px;line-height:1.6;">
                      This link can be used <strong style="color:#F5F6FA;">once</strong> and expires in
                      <strong style="color:#F5F6FA;">${expiresInMinutes} minutes</strong>.<br />
                      If you didn't request a password reset, you can safely ignore this email —
                      your password will not be changed.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:0 32px 28px 32px;text-align:center;border-top:1px solid #2A3040;">
              <p style="margin:16px 0 0 0;color:#9CA3B4;font-size:12px;line-height:1.5;">
                StudyLink — Peer tutoring for Caraga State University students<br />
                Sent to ${escapeHtml(params.to)}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}