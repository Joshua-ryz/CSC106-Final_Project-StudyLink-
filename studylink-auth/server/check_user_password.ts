import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  const users = await prisma.user.findMany({
    where: { email: { in: ['ferdy@carsu.edu.ph', 'raynejoshua.termoso@carsu.edu.ph', 'raynejoshua@carsu.edu.ph'] } },
    select: { user_id: true, email: true, password_hash: true }
  })
  console.log('User password hashes:')
  for (const u of users) {
    console.log(`- ${u.email}: ${u.password_hash}`)
    // Test common passwords
    for (const pwd of ['password123', 'password', 'test123', '12345678']) {
      const valid = await bcrypt.compare(pwd, u.password_hash)
      if (valid) console.log(`  -> Password: "${pwd}"`)
    }
  }
}

main().catch(e => console.error(e)).finally(() => prisma.$disconnect())
