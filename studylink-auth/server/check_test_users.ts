import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  // Find test users
  const users = await prisma.user.findMany({
    where: {
      OR: [
        { email: { contains: 'test' } },
        { email: { contains: 'bob' } },
        { email: { contains: 'jane' } },
      ]
    },
    include: {
      user_profiles: true,
      tutor_profiles: true
    }
  })

  console.log('Test users found:')
  users.forEach(u => {
    console.log(`- ${u.email} (user_id: ${u.user_id}) - is_tutor: ${u.is_tutor}, is_tutee: ${u.is_tutee}`)
    console.log(`  Profile: ${u.user_profiles?.first_name} ${u.user_profiles?.last_name || ''}`)
    console.log(`  TutorProfile: ${u.tutor_profiles ? 'yes' : 'no'}`)
  })
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect())
