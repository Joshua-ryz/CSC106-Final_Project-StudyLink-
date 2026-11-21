import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const users = await prisma.user.findMany({
    where: { is_tutor: false, is_tutee: true, account_status: 'Active' },
    select: { user_id: true, email: true, is_tutor: true, is_tutee: true }
  })
  console.log('Student users:')
  users.forEach(u => console.log(`- ${u.email} (user_id: ${u.user_id})`))
}

main().catch(e => console.error(e)).finally(() => prisma.$disconnect())
