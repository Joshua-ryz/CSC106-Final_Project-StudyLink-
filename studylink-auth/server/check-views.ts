import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const result1: any = await prisma.$queryRaw`SELECT * FROM tutor_rating_summary LIMIT 5`;
  console.log('tutor_rating_summary:', result1.map((r: any) => JSON.parse(JSON.stringify(r, (k, v) => typeof v === 'bigint' ? v.toString() : v))));

  const result2: any = await prisma.$queryRaw`SELECT * FROM tutor_directory LIMIT 5`;
  console.log('tutor_directory:', result2.map((r: any) => JSON.parse(JSON.stringify(r, (k, v) => typeof v === 'bigint' ? v.toString() : v))));

  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });