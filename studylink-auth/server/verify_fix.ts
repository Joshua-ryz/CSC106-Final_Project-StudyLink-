import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

async function main() {
  // Simulate what formatConversation does
  const conversation = await prisma.conversations.findUnique({
    where: { conversation_id: 1 },
    include: {
      participants: { include: { user_profiles: true } },
      messages: { take: 1, orderBy: { sent_at: 'desc' } }
    }
  })
  
  const currentUserId = 6 // Rayne (the user who started the conversation)
  
  const otherParticipant = conversation?.participants.find(p => p.user_id !== currentUserId)
  console.log('Other participant:', otherParticipant)
  
  if (otherParticipant) {
    console.log('Formatted participant:', {
      id: String(otherParticipant.user_id),
      fullName: otherParticipant.user_profiles
        ? `${otherParticipant.user_profiles.first_name} ${otherParticipant.user_profiles.last_name}`.trim()
        : 'Unknown User',
      avatar: otherParticipant.user_profiles?.profile_picture || null,
      role: otherParticipant.is_tutor && otherParticipant.is_tutee ? 'both' :
            otherParticipant.is_tutor ? 'tutor' : 'seeker',
    })
  }
  
  // Also test GET /api/conversations query for user 6
  const conversations = await prisma.conversations.findMany({
    where: {
      OR: [{ participant_one: 6 }, { participant_two: 6 }],
    },
    include: {
      participants: { include: { user_profiles: true } },
      messages: { take: 1, orderBy: { sent_at: 'desc' } },
    },
    orderBy: { last_message_at: 'desc' },
  })
  
  console.log('\nConversations for user 6:')
  for (const c of conversations) {
    const other = c.participants.find(p => p.user_id !== 6)
    console.log(`  Conv ${c.conversation_id}: other=${other?.user_profiles?.first_name} ${other?.user_profiles?.last_name}`)
  }
}

main().finally(() => prisma.$disconnect())
