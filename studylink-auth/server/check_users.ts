import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const users = await prisma.user.findMany({
    select: {
      user_id: true,
      email: true,
      is_tutor: true,
      is_tutee: true,
      account_status: true,
    }
  })
  console.log('All users:')
  users.forEach(u => console.log(`- ${u.email} (${u.user_id}) - tutor: ${u.is_tutor}, tutee: ${u.is_tutee}, status: ${u.account_status}`))
}

main().catch(e => console.error(e)).finally(() => prisma.$disconnect())
