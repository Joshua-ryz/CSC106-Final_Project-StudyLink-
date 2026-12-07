import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

async function main() {
  const result = await prisma.$queryRaw`SELECT definition FROM pg_views WHERE viewname = 'tutor_directory'`
  console.log('tutor_directory view definition:')
  console.log(result)
  await prisma.$disconnect()
}

main().catch(e => { console.error(e); process.exit(1); })