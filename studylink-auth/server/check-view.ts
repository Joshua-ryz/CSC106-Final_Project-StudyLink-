import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  // Check tutor_rating_summary view
  const r1 = await prisma.$queryRaw`SELECT * FROM tutor_rating_summary LIMIT 1`;
  const serialized1 = r1.map((row: any) => {
    const obj: any = {};
    for (const [key, value] of Object.entries(row)) {
      obj[key] = typeof value === 'bigint' ? value.toString() : value;
    }
    return obj;
  });
  console.log('tutor_rating_summary:', JSON.stringify(serialized1, null, 2));

  // Check tutor_directory view
  const r2 = await prisma.$queryRaw`SELECT * FROM tutor_directory LIMIT 1`;
  const serialized2 = r2.map((row: any) => {
    const obj: any = {};
    for (const [key, value] of Object.entries(row)) {
      obj[key] = typeof value === 'bigint' ? value.toString() : value;
    }
    return obj;
  });
  console.log('tutor_directory:', JSON.stringify(serialized2, null, 2));

  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });