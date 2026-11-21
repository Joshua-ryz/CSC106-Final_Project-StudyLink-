import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  // Get all tutors with their availability
  const tutors = await prisma.tutorProfile.findMany({
    where: { is_visible: true },
    include: {
      users: {
        include: {
          user_profiles: true,
          user_availability: {
            where: { is_active: true },
            include: { time_blocks: true }
          }
        }
      }
    }
  })

  console.log('=== Tutors and their availability ===')
  for (const tutor of tutors) {
    const profile = tutor.users.user_profiles
    const name = profile ? `${profile.first_name} ${profile.last_name}` : 'Unknown'
    console.log(`\n--- ${name} (user_id: ${tutor.users.user_id}, tutor_profile_id: ${tutor.tutor_profile_id}) ---`)
    console.log(`Email: ${tutor.users.email}`)
    console.log(`Availability records: ${tutor.users.user_availability.length}`)
    
    for (const avail of tutor.users.user_availability) {
      console.log(`  - Day: ${avail.day_of_week}, Block: ${avail.time_blocks.block_name}, Active: ${avail.is_active}`)
    }
  }
}

main().catch(e => console.error(e)).finally(() => prisma.$disconnect())
