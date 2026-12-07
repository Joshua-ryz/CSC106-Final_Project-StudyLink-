import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

async function main() {
  // Drop view first
  await prisma.$executeRawUnsafe(`DROP VIEW IF EXISTS tutor_directory;`)
  console.log('Dropped tutor_directory view')

  // Create view with profile_picture
  await prisma.$executeRawUnsafe(`
    CREATE VIEW tutor_directory AS
    SELECT
      tp.tutor_profile_id,
      tp.user_id,
      up.first_name,
      up.last_name,
      up.program,
      up.year_level,
      c.college_code,
      tp.description,
      up.profile_picture,
      s.average_rating,
      s.total_reviews
    FROM (
      (
        (
          (tutor_profiles tp
          JOIN users u ON (u.user_id = tp.user_id AND u.account_status = 'Active'::account_status_enum))
          JOIN user_profiles up ON (up.user_id = tp.user_id))
          LEFT JOIN colleges c ON (c.college_id = up.college_id)
        )
        JOIN tutor_rating_summary s ON (s.tutor_profile_id = tp.tutor_profile_id)
      )
    WHERE (tp.is_visible = true);
  `)
  console.log('✅ tutor_directory view updated with profile_picture')

  // Verify
  const result = await prisma.$queryRaw`SELECT * FROM tutor_directory LIMIT 1`
  console.log('Sample row:', result)

  await prisma.$disconnect()
}

main().catch(e => { console.error(e); process.exit(1); })