import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  // Check user_availability for user_id 2 (tutor)
  const availability = await prisma.user_availability.findMany({
    where: { user_id: 2 },
    include: { time_blocks: true }
  });
  console.log('user_availability for user_id 2:', JSON.stringify(availability, (k, v) => typeof v === 'bigint' ? v.toString() : v, 2));

  // Check day of week for 2026-11-20
  const date = new Date('2026-11-20');
  console.log('Day of week for 2026-11-20:', date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase());

  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });