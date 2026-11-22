import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

async function main() {
  const conversations = await prisma.conversations.findMany({
    include: {
      participants: true
    }
  })
  
  console.log('=== All Conversations with participants ===')
  for (const c of conversations) {
    console.log(`Conversation ${c.conversation_id}:`)
    console.log(`  participant_one: ${c.participant_one}`)
    console.log(`  participant_two: ${c.participant_two}`)
    console.log(`  request_id: ${c.request_id}`)
    console.log(`  participants relation:`, c.participants)
  }
  
  // Also check users
  const users = await prisma.user.findMany({
    where: { user_id: { in: [6, 18] } },
    include: { user_profiles: true }
  })
  console.log('\n=== Users 6 and 18 ===')
  for (const u of users) {
    console.log(`user_id: ${u.user_id}, email: ${u.email}, is_tutor: ${u.is_tutor}, is_tutee: ${u.is_tutee}`)
    console.log(`  profile:`, u.user_profiles)
  }
}

main().finally(() => prisma.$disconnect())
