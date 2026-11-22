import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

async function main() {
  // Fix conversation 1 - add missing participants
  const conv = await prisma.conversations.findUnique({
    where: { conversation_id: 1 },
    include: { participants: true }
  })
  
  console.log('Before fix:', conv?.participants)
  
  // Connect participants 6 and 18
  await prisma.conversations.update({
    where: { conversation_id: 1 },
    data: {
      participants: {
        connect: [{ user_id: 6 }, { user_id: 18 }],
      },
    },
  })
  
  const fixed = await prisma.conversations.findUnique({
    where: { conversation_id: 1 },
    include: { participants: { include: { user_profiles: true } } }
  })
  
  console.log('After fix:', fixed?.participants.map(p => ({ id: p.user_id, name: p.user_profiles?.first_name + ' ' + p.user_profiles?.last_name })))
}

main().finally(() => prisma.$disconnect())
