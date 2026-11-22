import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

async function main() {
  const conversations = await prisma.conversations.findMany({
    include: {
      participants: {
        include: { user_profiles: true }
      },
      messages: {
        take: 5,
        orderBy: { sent_at: 'desc' }
      }
    }
  })
  
  console.log('=== All Conversations ===')
  for (const c of conversations) {
    console.log(`Conversation ${c.conversation_id}:`)
    console.log(`  participant_one: ${c.participant_one}`)
    console.log(`  participant_two: ${c.participant_two}`)
    console.log(`  request_id: ${c.request_id}`)
    console.log(`  last_message_at: ${c.last_message_at}`)
    console.log(`  participants:`)
    for (const p of c.participants) {
      console.log(`    user_id: ${p.user_id}, name: ${p.user_profiles?.first_name} ${p.user_profiles?.last_name}, is_tutor: ${p.is_tutor}, is_tutee: ${p.is_tutee}`)
    }
    console.log(`  messages: ${c.messages.length}`)
    for (const m of c.messages) {
      console.log(`    ${m.message_id}: "${m.message_text}" from ${m.sender_id} at ${m.sent_at}`)
    }
  }
}

main().finally(() => prisma.$disconnect())
