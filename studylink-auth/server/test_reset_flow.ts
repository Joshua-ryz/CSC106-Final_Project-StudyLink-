/**
 * End-to-end test for the password reset flow.
 *
 * SAFE BY DESIGN:
 * - Test A exercises the real forgot-password endpoint for the account owner's
 *   own registered address (sends one real email; token left valid for 30 min
 *   so the owner can try the link themselves).
 * - Test B runs the destructive chain (reset, login, revoke, reuse, expiry)
 *   against a THROWAWAY account that this script creates and deletes itself.
 *   The owner's real password and sessions are never modified.
 *
 * Requires the local server running on port 3001 (npm run dev).
 * Run: npx tsx test_reset_flow.ts
 */
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'

const prisma = new PrismaClient()
const BASE = 'http://localhost:3001/api'

const OWNER_EMAIL = 'raynejoshua.termoso@carsu.edu.ph' // account owner (matches git identity)
const OLD_PASSWORD = 'OldPass123!'
const NEW_PASSWORD = 'NewPass456$'

let failures = 0
function check(name: string, cond: boolean, extra?: string) {
  if (cond) {
    console.log(`  PASS  ${name}`)
  } else {
    failures++
    console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ''}`)
  }
}

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex')
}

async function postJson(path: string, body: unknown, cookie?: string) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body),
  })
  let data: any = null
  try { data = await res.json() } catch { /* non-JSON */ }
  const setCookies = typeof (res.headers as any).getSetCookie === 'function'
    ? (res.headers as any).getSetCookie() as string[]
    : []
  return { status: res.status, data, setCookies }
}

async function main() {
  /* ================================================================== */
  console.log('\n=== TEST A: forgot-password (real endpoint, real email) ===')
  /* ================================================================== */

  // A1: registered email → generic 200 + email attempted + token row created
  const owner = await prisma.user.findFirst({
    where: { email: { equals: OWNER_EMAIL, mode: 'insensitive' } },
    select: { user_id: true, email: true },
  })
  check('owner account exists in DB', !!owner, OWNER_EMAIL)

  if (owner) {
    const tokensBefore = await prisma.passwordResetToken.count({ where: { user_id: owner.user_id } })
    const respA = await postJson('/auth/forgot-password', { email: OWNER_EMAIL })
    check('A1 forgot-password returns 200', respA.status === 200, `got ${respA.status}: ${JSON.stringify(respA.data)}`)
    check(
      'A1 generic anti-enumeration message',
      respA.data?.message === 'If an account exists with that email, you will receive a password reset link shortly.',
      JSON.stringify(respA.data)
    )

    const tokensAfter = await prisma.passwordResetToken.findMany({
      where: { user_id: owner.user_id },
      orderBy: { created_at: 'desc' },
      take: 1,
    })
    check('A2 exactly one new token row created', tokensAfter.length > 0 && (await prisma.passwordResetToken.count({ where: { user_id: owner.user_id } })) === tokensBefore + 1)
    const newest = tokensAfter[0]
    if (newest) {
      const ttlMinutes = (newest.expires_at.getTime() - newest.created_at.getTime()) / 60000
      check('A3 token TTL is ~30 minutes', ttlMinutes > 29 && ttlMinutes <= 31, `TTL=${ttlMinutes.toFixed(1)}min`)
      check('A4 token stored hashed (64 hex chars, not the plaintext)', /^[0-9a-f]{64}$/.test(newest.token_hash))
      check('A5 token not used yet', newest.used_at === null)
    }
    console.log('  INFO  Check the inbox of', OWNER_EMAIL, '(and spam) for the reset email.')
  }

  // A6: unregistered CSU email → IDENTICAL generic response (no enumeration)
  const ghostEmail = `no-such-account-${Date.now()}@carsu.edu.ph`
  const respGhost = await postJson('/auth/forgot-password', { email: ghostEmail })
  check(
    'A6 unregistered email gets identical 200 response',
    respGhost.status === 200 &&
      respGhost.data?.message === 'If an account exists with that email, you will receive a password reset link shortly.',
    `got ${respGhost.status}: ${JSON.stringify(respGhost.data)}`
  )
  const ghostUser = await prisma.user.findFirst({ where: { email: ghostEmail } })
  check('A7 no user/token created for unregistered email', !ghostUser)

  // A8: mixed case + spaces still match (normalization)
  const respMixed = await postJson('/auth/forgot-password', { email: `  ${OWNER_EMAIL.toUpperCase()}  ` })
  check('A8 uppercase/whitespace email accepted (200)', respMixed.status === 200, `got ${respMixed.status}`)

  /* ================================================================== */
  console.log('\n=== TEST B: full reset chain on throwaway account ===')
  /* ================================================================== */

  const ts = Date.now()
  const testEmail = `resetflow-test-${ts}@carsu.edu.ph`
  const knownToken = crypto.randomBytes(32).toString('hex')
  const expiredToken = crypto.randomBytes(32).toString('hex')
  const unknownToken = crypto.randomBytes(32).toString('hex')

  // B0: create throwaway account with a known old password
  const oldHash = await bcrypt.hash(OLD_PASSWORD, 12)
  const testUser = await prisma.user.create({
    data: { email: testEmail, password_hash: oldHash },
    select: { user_id: true },
  })
  console.log(`  created throwaway user_id=${testUser.user_id} (${testEmail})`)

  try {
    // B1: login with old password → capture refresh cookie (an "old session")
    const loginOld = await postJson('/auth/login', { email: testEmail, password: OLD_PASSWORD })
    check('B1 login with old password succeeds (200)', loginOld.status === 200, JSON.stringify(loginOld.data))
    const refreshCookie = loginOld.setCookies
      .map((c) => c.split(';')[0])
      .find((c) => c.startsWith('refreshToken='))
    check('B1 refresh cookie issued', !!refreshCookie)

    // B2: insert a known valid reset token (what forgot-password creates)
    await prisma.passwordResetToken.create({
      data: {
        user_id: testUser.user_id,
        token_hash: sha256(knownToken),
        expires_at: new Date(Date.now() + 30 * 60 * 1000),
      },
    })

    // B3: reset password with the valid token
    const resetResp = await postJson('/auth/reset-password', {
      token: knownToken,
      password: NEW_PASSWORD,
      confirmPassword: NEW_PASSWORD,
    })
    check('B3 reset with valid token succeeds (200)', resetResp.status === 200, `got ${resetResp.status}: ${JSON.stringify(resetResp.data)}`)

    // B4: the old refresh session must now be revoked
    const refreshResp = await postJson('/auth/refresh', {}, refreshCookie)
    check('B4 old refresh token revoked after reset (401)', refreshResp.status === 401, `got ${refreshResp.status}`)

    // B5: login with the NEW password works
    const loginNew = await postJson('/auth/login', { email: testEmail, password: NEW_PASSWORD })
    check('B5 login with new password succeeds (200)', loginNew.status === 200, JSON.stringify(loginNew.data))

    // B6: login with the OLD password fails
    const loginOldAgain = await postJson('/auth/login', { email: testEmail, password: OLD_PASSWORD })
    check('B6 login with old password rejected (401)', loginOldAgain.status === 401, `got ${loginOldAgain.status}`)

    // B7: reusing the same reset token fails ("already been used")
    const reuseResp = await postJson('/auth/reset-password', {
      token: knownToken,
      password: 'AnotherPass789#',
      confirmPassword: 'AnotherPass789#',
    })
    check(
      'B7 reused token rejected (400, "already been used")',
      reuseResp.status === 400 && /already been used/i.test(reuseResp.data?.message || ''),
      `got ${reuseResp.status}: ${JSON.stringify(reuseResp.data)}`
    )

    // B8: expired token fails ("has expired").
    // The live DB enforces CHECK (expires_at > created_at) via chk_reset_expiry,
    // so backdate created_at too: created 2h ago, expired 1h ago.
    await prisma.passwordResetToken.create({
      data: {
        user_id: testUser.user_id,
        token_hash: sha256(expiredToken),
        created_at: new Date(Date.now() - 2 * 60 * 60 * 1000),
        expires_at: new Date(Date.now() - 60 * 60 * 1000),
      },
    })
    const expiredResp = await postJson('/auth/reset-password', {
      token: expiredToken,
      password: 'ExpiredPass101%',
      confirmPassword: 'ExpiredPass101%',
    })
    check(
      'B8 expired token rejected (400, "has expired")',
      expiredResp.status === 400 && /expired/i.test(expiredResp.data?.message || ''),
      `got ${expiredResp.status}: ${JSON.stringify(expiredResp.data)}`
    )

    // B9: never-issued token fails ("invalid")
    const unknownResp = await postJson('/auth/reset-password', {
      token: unknownToken,
      password: 'UnknownPass112&',
      confirmPassword: 'UnknownPass112&',
    })
    check(
      'B9 unknown token rejected (400, "invalid")',
      unknownResp.status === 400 && /invalid/i.test(unknownResp.data?.message || ''),
      `got ${unknownResp.status}: ${JSON.stringify(unknownResp.data)}`
    )

    // B10: weak password rejected by validation (400 with field errors)
    const weakResp = await postJson('/auth/reset-password', {
      token: crypto.randomBytes(32).toString('hex'),
      password: 'weak',
      confirmPassword: 'weak',
    })
    check('B10 weak password rejected (400)', weakResp.status === 400, `got ${weakResp.status}`)

    // B11: mismatched confirm rejected (400)
    const mismatchResp = await postJson('/auth/reset-password', {
      token: crypto.randomBytes(32).toString('hex'),
      password: 'GoodPass123!',
      confirmPassword: 'DifferentPass123!',
    })
    check('B11 password/confirm mismatch rejected (400)', mismatchResp.status === 400, `got ${mismatchResp.status}`)
  } finally {
    // Cleanup: delete ONLY the throwaway account (FK cascade removes its
    // tokens/refresh rows). The owner's data is untouched.
    await prisma.user.delete({ where: { user_id: testUser.user_id } })
    console.log(`  cleaned up throwaway user_id=${testUser.user_id}`)
  }

  console.log('\n==========================================')
  if (failures === 0) {
    console.log('ALL TESTS PASSED')
  } else {
    console.log(`${failures} TEST(S) FAILED`)
  }
  console.log('==========================================')
  await prisma.$disconnect()
  process.exit(failures === 0 ? 0 : 1)
}

main().catch(async (e) => {
  console.error('TEST SCRIPT ERROR:', e)
  await prisma.$disconnect()
  process.exit(1)
})