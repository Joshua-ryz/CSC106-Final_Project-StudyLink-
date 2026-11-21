import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  // Test user IDs to delete
  const testUserIds = [1, 2, 3, 4, 7, 9, 10, 12, 13, 16, 17]

  // Delete in correct order due to foreign keys
  console.log('Deleting related records...')

  // Delete tutoring_requests where student or tutor is a test user
  const deletedRequests = await prisma.tutoring_requests.deleteMany({
    where: {
      OR: [
        { student_id: { in: testUserIds } },
        { tutor_profiles: { user_id: { in: testUserIds } } }
      ]
    }
  })
  console.log(`Deleted ${deletedRequests.count} tutoring_requests`)

  // Delete reviews
  const deletedReviews = await prisma.reviews.deleteMany({
    where: {
      OR: [
        { student_id: { in: testUserIds } },
        { tutor_profiles: { user_id: { in: testUserIds } } }
      ]
    }
  })
  console.log(`Deleted ${deletedReviews.count} reviews`)

  // Delete messages
  const deletedMessages = await prisma.messages.deleteMany({
    where: { sender_id: { in: testUserIds } }
  })
  console.log(`Deleted ${deletedMessages.count} messages`)

  // Delete notifications
  const deletedNotifications = await prisma.notifications.deleteMany({
    where: { user_id: { in: testUserIds } }
  })
  console.log(`Deleted ${deletedNotifications.count} notifications`)

  // Delete conversations (table may not exist yet)
  try {
    const deletedConversations = await prisma.conversations.deleteMany({
      where: {
        OR: [
          { participant_one: { in: testUserIds } },
          { participant_two: { in: testUserIds } }
        ]
      }
    })
    console.log(`Deleted ${deletedConversations.count} conversations`)
  } catch (e) {
    console.log('Conversations table not found, skipping...')
  }

  // Delete tutor_subjects
  const deletedTutorSubjects = await prisma.tutor_subjects.deleteMany({
    where: { tutor_profiles: { user_id: { in: testUserIds } } }
  })
  console.log(`Deleted ${deletedTutorSubjects.count} tutor_subjects`)

  // Delete tutor_profiles
  const deletedTutorProfiles = await prisma.tutorProfile.deleteMany({
    where: { user_id: { in: testUserIds } }
  })
  console.log(`Deleted ${deletedTutorProfiles.count} tutor_profiles`)

  // Delete user_availability
  const deletedAvailability = await prisma.user_availability.deleteMany({
    where: { user_id: { in: testUserIds } }
  })
  console.log(`Deleted ${deletedAvailability.count} user_availability`)

  // Delete tutee_subjects
  const deletedTuteeSubjects = await prisma.tutee_subjects.deleteMany({
    where: { user_id: { in: testUserIds } }
  })
  console.log(`Deleted ${deletedTuteeSubjects.count} tutee_subjects`)

  // Delete subjects created by test users
  const deletedSubjects = await prisma.subjects.deleteMany({
    where: { created_by: { in: testUserIds } }
  })
  console.log(`Deleted ${deletedSubjects.count} subjects`)

  // Delete user_profiles
  const deletedProfiles = await prisma.user_profiles.deleteMany({
    where: { user_id: { in: testUserIds } }
  })
  console.log(`Deleted ${deletedProfiles.count} user_profiles`)

  // Delete refresh_tokens
  const deletedRefreshTokens = await prisma.refreshToken.deleteMany({
    where: { user_id: { in: testUserIds } }
  })
  console.log(`Deleted ${deletedRefreshTokens.count} refresh_tokens`)

  // Delete password_reset_tokens
  const deletedResetTokens = await prisma.passwordResetToken.deleteMany({
    where: { user_id: { in: testUserIds } }
  })
  console.log(`Deleted ${deletedResetTokens.count} password_reset_tokens`)

  // Delete reports
  const deletedReports = await prisma.reports.deleteMany({
    where: {
      OR: [
        { reporter_id: { in: testUserIds } },
        { reported_user_id: { in: testUserIds } },
        { handled_by: { in: testUserIds } }
      ]
    }
  })
  console.log(`Deleted ${deletedReports.count} reports`)

  // Delete request_status_history
  const deletedHistory = await prisma.request_status_history.deleteMany({
    where: { changed_by: { in: testUserIds } }
  })
  console.log(`Deleted ${deletedHistory.count} request_status_history`)

  // Finally delete users
  const deletedUsers = await prisma.user.deleteMany({
    where: { user_id: { in: testUserIds } }
  })
  console.log(`Deleted ${deletedUsers.count} users`)

  console.log('Done!')
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect())