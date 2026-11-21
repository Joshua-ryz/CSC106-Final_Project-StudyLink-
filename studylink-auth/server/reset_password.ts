import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  const newPassword = 'password123'
  const passwordHash = await bcrypt.hash(newPassword, 12)
  
  await prisma.user.updateMany({
    where: { email: { in: ['ferdy@carsu.edu.ph', 'raynejoshua.termoso@carsu.edu.ph', 'raynejoshua@carsu.edu.ph'] } },
    data: { password_hash: passwordHash }
  })
  
  console.log('Passwords reset to "password123" for all tutors')
}

main().catch(e => console.error(e)).finally(() => prisma.$disconnect())
