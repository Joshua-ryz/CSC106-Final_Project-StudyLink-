import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany();
  console.log('=== USERS ===');
  console.log(JSON.stringify(users, null, 2));

  const profiles = await prisma.user_profiles.findMany();
  console.log('=== USER_PROFILES ===');
  console.log(JSON.stringify(profiles, null, 2));

  const tuteeSubjects = await prisma.tutee_subjects.findMany({ include: { subjects: true }});
  console.log('=== TUTEE_SUBJECTS ===');
  console.log(JSON.stringify(tuteeSubjects, null, 2));

  const tutorProfiles = await prisma.tutorProfile.findMany();
  console.log('=== TUTOR_PROFILES ===');
  console.log(JSON.stringify(tutorProfiles, null, 2));

  const tutorSubjects = await prisma.tutor_subjects.findMany({ include: { subjects: true }});
  console.log('=== TUTOR_SUBJECTS ===');
  console.log(JSON.stringify(tutorSubjects, null, 2));

  const avail = await prisma.user_availability.findMany({ include: { time_blocks: true }});
  console.log('=== USER_AVAILABILITY ===');
  console.log(JSON.stringify(avail, null, 2));

  const tokens = await prisma.refreshToken.findMany();
  console.log('=== REFRESH_TOKENS ===');
  console.log(JSON.stringify(tokens, null, 2));

  const subjects = await prisma.subjects.findMany();
  console.log('=== SUBJECTS ===');
  console.log(JSON.stringify(subjects, null, 2));

  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });