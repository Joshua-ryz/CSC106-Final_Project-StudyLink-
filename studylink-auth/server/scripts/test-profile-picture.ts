import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  // Get the first user (or specify user_id)
  const user = await prisma.user.findFirst({
    select: { user_id: true, email: true },
  })

  if (!user) {
    console.log('No users found')
    return
  }

  console.log(`Testing with user: ${user.email} (id: ${user.user_id})`)

  // Test URL
  const testUrl = 'https://example.com/test-avatar.png'

  // 1. Write profile_picture
  console.log('\n1. Writing profile_picture...')
  const updated = await prisma.user_profiles.update({
    where: { user_id: user.user_id },
    data: { profile_picture: testUrl },
    select: { profile_picture: true, user_id: true },
  })
  console.log('   Write result:', updated)

  // 2. Read it back
  console.log('\n2. Reading profile_picture...')
  const profile = await prisma.user_profiles.findUnique({
    where: { user_id: user.user_id },
    select: { profile_picture: true, user_id: true },
  })
  console.log('   Read result:', profile)

  // 3. Verify match
  if (profile?.profile_picture === testUrl) {
    console.log('\n✅ SUCCESS: profile_picture column is writable and readable')
  } else {
    console.log('\n❌ FAILURE: profile_picture mismatch')
    console.log('   Expected:', testUrl)
    console.log('   Got:', profile?.profile_picture)
  }

  // 4. Clean up - set back to null
  console.log('\n3. Cleaning up (setting to null)...')
  await prisma.user_profiles.update({
    where: { user_id: user.user_id },
    data: { profile_picture: null },
  })
  console.log('   Done')
}

main()
  .catch((e) => {
    console.error('Error:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })