import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const timeBlockIds = [1, 2, 3];
  for (const day of days) {
    for (const tbId of timeBlockIds) {
      await prisma.user_availability.create({
        data: {
          user_id: 10,
          time_block_id: tbId,
          day_of_week: day as any,
          is_active: true,
        },
      });
    }
  }
  console.log('Added availability for user_id 10');
  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });