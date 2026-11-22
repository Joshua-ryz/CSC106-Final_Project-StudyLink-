import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const timeBlocks = await prisma.time_blocks.findMany()
  console.log('Time blocks:')
  timeBlocks.forEach(tb => console.log(`- ${tb.block_name} (id: ${tb.time_block_id})`))
}

main().catch(e => console.error(e)).finally(() => prisma.$disconnect())
