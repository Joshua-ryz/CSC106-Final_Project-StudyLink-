/**
 * Seed the `colleges` table from the shared college list.
 *
 * Single source of truth: ../src/constants/colleges.ts (used by the
 * CollegeSelector on registration and Edit Profile).
 *
 * SAFE: upserts by college_code only. It never deletes rows and never
 * resets existing data — existing colleges keep their college_id, and
 * existing user_profiles.college_id values remain valid.
 *
 * Usage: npx tsx seed_colleges.ts
 */

import { PrismaClient } from '@prisma/client'
import { colleges } from '../src/constants/colleges'

const prisma = new PrismaClient()

async function main() {
  console.log(`Seeding ${colleges.length} colleges (upsert by code)...`)

  for (const c of colleges) {
    const existing = await prisma.colleges.findUnique({
      where: { college_code: c.code },
      select: { college_id: true },
    })

    if (existing) {
      // Keep the existing row (and its college_id); only sync the name.
      await prisma.colleges.update({
        where: { college_code: c.code },
        data: { college_name: c.name },
      })
      console.log(`  ✓ ${c.code} (college_id=${existing.college_id}) name synced`)
    } else {
      const created = await prisma.colleges.create({
        data: { college_code: c.code, college_name: c.name, is_active: true },
        select: { college_id: true },
      })
      console.log(`  + ${c.code} created (college_id=${created.college_id})`)
    }
  }

  const total = await prisma.colleges.count()
  console.log(`Done. colleges table now has ${total} rows.`)
}

main()
  .catch((e) => {
    console.error('Seed failed:', e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())