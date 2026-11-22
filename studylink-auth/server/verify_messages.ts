import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

async function main() {
  const userId = 6
  const conversationId = 1
  
  // Simulate GET /api/conversations/:id/messages verification
  const conversation = await prisma.conversations.findFirst({
    where: {
      conversation_id: conversationId,
      OR: [{ participant_one: userId }, { participant_two: userId }],
    },
  })
  
  console.log('Conversation found:', !!conversation)
  console.log('Conversation:', conversation)
  
  // Now fetch messages
  const messages = await prisma.messages.findMany({
    where: { conversation_id: conversationId },
    orderBy: { sent_at: 'desc' },
    take: 50,
    include: {
      users: {
        select: {
          user_id: true,
          user_profiles: { select: { first_name: true, last_name: true, profile_picture: true } },
        },
      },
    },
  })
  
  console.log('Messages:', messages.length)
  for (const m of messages) {
    console.log(`  ${m.message_id}: "${m.message_text}" from ${m.sender_id}`)
  }
}

main().finally(() => prisma.$disconnect())
