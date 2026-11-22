import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  // Find all tutors
  const tutors = await prisma.tutorProfile.findMany({
    where: { is_visible: true },
    include: {
      users: {
        include: {
          user_profiles: true
        }
      },
      tutor_subjects: {
        include: { subjects: true }
      },
      reviews: true
    }
  })

  console.log('All tutors in database:')
  tutors.forEach(t => {
    const profile = t.users.user_profiles
    const name = profile ? `${profile.first_name} ${profile.last_name}` : 'Unknown'
    const email = t.users.email
    const completedSessions = 0 // Would need to query tutoring_requests
    console.log(`- ${name} (${email}) - user_id: ${t.users.user_id}`)
    console.log(`  Subjects: ${t.tutor_subjects.map(ts => ts.subjects.subject_name).join(', ')}`)
    console.log(`  Reviews: ${t.reviews.length}`)
    console.log(`  Bio: ${t.description || 'none'}`)
  })
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect())
