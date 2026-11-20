import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const tutors = await prisma.tutorProfile.findMany({
    include: {
      users: { select: { user_id: true, email: true } }
    }
  });
  console.log('Tutor profiles:', JSON.stringify(tutors, (k, v) => typeof v === 'bigint' ? v.toString() : v, 2));
  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });