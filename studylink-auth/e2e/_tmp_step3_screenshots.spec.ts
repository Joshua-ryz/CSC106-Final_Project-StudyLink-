/**
 * TEMPORARY — captures Step 3 screenshots (desktop + small phone) for both roles
 * to verify spacing is clean after removing the Availability section. Delete after use.
 */

import { test } from '@playwright/test'

async function goToStep3(page: import('@playwright/test').Page, role: 'student' | 'tutor') {
  await page.goto('/register')
  await page.waitForLoadState('networkidle')
  await page.fill('input[id="fullName"]', 'Spacing Check')
  await page.fill('input[id="email"]', `spacing.${role}.${Date.now()}@carsu.edu.ph`)
  await page.fill('input[id="course"]', 'BS Computer Science')
  await page.click('button:has-text("Continue")')
  await page.click(
    role === 'student'
      ? 'button[role="radio"]:has-text("I need tutoring")'
      : 'button[role="radio"]:has-text("I want to be a tutor")'
  )
  await page.click('button:has-text("Continue")')
  // Wait for step 3 content (Year Level select is rendered in the details section)
  await page.waitForSelector('select[id*="yearLevel"]', { timeout: 10000 })
}

test('step 3 screenshots - student', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await goToStep3(page, 'student')
  await page.screenshot({ path: 'step3-student-desktop.png', fullPage: true })

  await page.setViewportSize({ width: 360, height: 740 })
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'step3-student-mobile-360.png', fullPage: true })
})

test('step 3 screenshots - tutor', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await goToStep3(page, 'tutor')
  await page.screenshot({ path: 'step3-tutor-desktop.png', fullPage: true })

  await page.setViewportSize({ width: 360, height: 740 })
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'step3-tutor-mobile-360.png', fullPage: true })
})