import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  const newPassword = 'password123'
  const passwordHash = await bcrypt.hash(newPassword, 12)
  
  await prisma.user.updateMany({
    where: { email: { in: ['john_tutee@carsu.edu.ph', 'raynetermoso@carsu.edu.ph'] } },
    data: { password_hash: passwordHash }
  })
  
  console.log('Passwords reset to "password123" for all students')
}

main().catch(e => console.error(e)).finally(() => prisma.$disconnect())
