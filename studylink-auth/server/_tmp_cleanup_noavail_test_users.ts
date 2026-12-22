/**
 * TEMPORARY — removes the test accounts created while verifying registration
 * without availability. Deletes only users whose email starts with the test
 * prefixes used in this session. No other data is touched.
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const prefixes = ['noavail.', 'ui.student.', 'ui.tutor.', 'spacing.']

  const users = await prisma.user.findMany({
    where: {
      OR: prefixes.map(p => ({ email: { startsWith: p, mode: 'insensitive' } })),
    },
    select: { user_id: true, email: true },
  })
  const ids = users.map(u => u.user_id)
  console.log('Test users to delete:', users)
  if (ids.length === 0) {
    console.log('Nothing to delete.')
    return
  }

  // Related records first (foreign keys), mirroring delete_test_users.ts
  await prisma.notifications.deleteMany({ where: { user_id: { in: ids } } })
  await prisma.tutor_subjects.deleteMany({ where: { tutor_profiles: { user_id: { in: ids } } } })
  await prisma.tutorProfile.deleteMany({ where: { user_id: { in: ids } } })
  await prisma.user_availability.deleteMany({ where: { user_id: { in: ids } } })
  await prisma.tutee_subjects.deleteMany({ where: { user_id: { in: ids } } })
  await prisma.user_profiles.deleteMany({ where: { user_id: { in: ids } } })
  await prisma.refreshToken.deleteMany({ where: { user_id: { in: ids } } })
  await prisma.passwordResetToken.deleteMany({ where: { user_id: { in: ids } } })
  const del = await prisma.user.deleteMany({ where: { user_id: { in: ids } } })
  console.log(`Deleted ${del.count} test users`)

  const avTotal = await prisma.user_availability.count()
  console.log('Total availability rows still in DB (untouched):', avTotal)
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect())