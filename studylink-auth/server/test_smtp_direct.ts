/**
 * Direct SMTP diagnostic: verifies Gmail SMTP connectivity and login using the
 * credentials from server/.env, then sends a TEST email to the configured
 * sender address itself (so nothing goes to a stranger).
 * NEVER prints the password.
 */
import dotenv from 'dotenv'
import nodemailer from 'nodemailer'

dotenv.config()

const host = process.env.SMTP_HOST || 'smtp.gmail.com'
const port = parseInt(process.env.SMTP_PORT || '587', 10)
const user = process.env.SMTP_USER || ''
const pass = process.env.SMTP_PASS || ''

async function main() {
  console.log(`Connecting to ${host}:${port} as ${user} ...`)
  console.log(`App password present: ${pass ? 'yes (length ' + pass.length + ')' : 'NO — SMTP_PASS is empty'}`)

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port === 587,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  })

  try {
    await transporter.verify()
    console.log('VERIFY OK — connection + login succeeded')
  } catch (err: any) {
    console.log(`VERIFY FAILED — code: ${err.code || '?'}`)
    console.log(`  message: ${err.message}`)
    console.log(`  response: ${err.response || '?'}`)
    process.exit(1)
  }

  // Send a self-addressed test email (sender → sender) so no third party receives anything
  const info = await transporter.sendMail({
    from: `"StudyLink Support" <${user}>`,
    to: user,
    subject: 'StudyLink SMTP test (safe to delete)',
    text: 'This is a connectivity test from the StudyLink backend. If you received it, Gmail SMTP works from this machine.',
  })
  console.log('SEND OK — messageId:', info.messageId)
  console.log('Accepted recipients:', JSON.stringify(info.accepted))
  console.log('Rejected recipients:', JSON.stringify(info.rejected))
  if (info.rejected && info.rejected.length > 0) process.exit(2)
}

main().catch((err) => {
  console.log('UNEXPECTED ERROR:', err.code || '', err.message)
  process.exit(1)
})