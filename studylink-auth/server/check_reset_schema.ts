/**
 * READ-ONLY diagnostic: verify live Supabase schema matches what the
 * forgot/reset password flow needs (users, password_reset_tokens, refresh_tokens).
 * No writes. Prints no passwords or token hashes.
 */
import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

async function main() {
  const tables: { table_name: string }[] = await prisma.$queryRawUnsafe(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`
  )
  console.log('=== TABLES (public schema) ===')
  console.log(tables.map(t => t.table_name).join(', '))

  for (const tbl of ['users', 'password_reset_tokens', 'refresh_tokens']) {
    const cols: { column_name: string; data_type: string; is_nullable: string }[] = await prisma.$queryRawUnsafe(
      `SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`,
      tbl
    )
    console.log(`\n=== COLUMNS of ${tbl} ===`)
    if (cols.length === 0) {
      console.log('  (table does not exist!)')
    } else {
      cols.forEach(c => console.log(`  ${c.column_name}  ${c.data_type}  nullable=${c.is_nullable}`))
    }
  }

  // Email data quality: check for case/whitespace duplicates and leading/trailing spaces
  const emailStats: { total: bigint; with_spaces: bigint; uppercase: bigint }[] = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*)::bigint AS total,
            COUNT(*) FILTER (WHERE email <> btrim(email))::bigint AS with_spaces,
            COUNT(*) FILTER (WHERE email <> lower(email))::bigint AS uppercase
     FROM users`
  )
  console.log('\n=== EMAIL DATA QUALITY (users) ===')
  console.log(JSON.stringify({ ...emailStats[0], total: String(emailStats[0].total), with_spaces: String(emailStats[0].with_spaces), uppercase: String(emailStats[0].uppercase) }))

  const dupes: { email: string; n: bigint }[] = await prisma.$queryRawUnsafe(
    `SELECT lower(btrim(email)) AS email, COUNT(*)::bigint AS n FROM users GROUP BY 1 HAVING COUNT(*) > 1`
  )
  console.log('Duplicate emails (case/space-insensitive):', dupes.length ? JSON.stringify(dupes.map(d => ({ ...d, n: String(d.n) }))) : 'none')

  const sample: { user_id: number; email: string }[] = await prisma.$queryRawUnsafe(
    `SELECT user_id, email FROM users ORDER BY user_id LIMIT 10`
  )
  console.log('\n=== SAMPLE USERS (id + email only) ===')
  sample.forEach(u => console.log(`  ${u.user_id}: ${u.email}`))

  const resetCount: { n: bigint }[] = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*)::bigint AS n FROM password_reset_tokens`
  ).catch(() => [{ n: 0n } as { n: bigint }])
  console.log('\npassword_reset_tokens row count:', String(resetCount[0]?.n ?? 'n/a'))

  await prisma.$disconnect()
}

main().catch(e => { console.error('CHECK FAILED:', e.message); process.exit(1) })