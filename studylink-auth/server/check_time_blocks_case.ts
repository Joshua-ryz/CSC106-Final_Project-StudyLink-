import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const timeBlocks = await prisma.time_blocks.findMany()
  console.log('Time blocks (exact case):')
  timeBlocks.forEach(tb => console.log(`- "${tb.block_name}" (id: ${tb.time_block_id})`))
  
  // Test the query used in PUT /api/availability
  const result = await prisma.time_blocks.findMany({
    where: { block_name: { in: ['morning', 'afternoon', 'evening'] } },
    select: { time_block_id: true, block_name: true },
  })
  console.log('\nQuery result for lowercase names:')
  console.log(result)
}

main().catch(e => console.error(e)).finally(() => prisma.$disconnect())
