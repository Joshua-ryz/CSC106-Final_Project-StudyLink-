/**
 * TEMPORARY test — verifies full UI registration works WITHOUT the Availability section.
 * Runs student (seeker) and tutor flows end-to-end to the dashboard. Delete after use.
 */

import { test, expect } from '@playwright/test'

const ts = Date.now()

async function assertNoAvailabilitySection(page: import('@playwright/test').Page) {
  // The AvailabilityPicker rendered checkboxes with these aria-labels
  await expect(page.locator('input[aria-label="Morning availability"]')).toHaveCount(0)
  await expect(page.locator('input[aria-label="Afternoon availability"]')).toHaveCount(0)
  await expect(page.locator('input[aria-label="Evening availability"]')).toHaveCount(0)
  // No "Availability" / "Tutor Availability" section labels
  await expect(page.getByText('Tutor Availability')).toHaveCount(0)
  await expect(page.getByText('Morning (8AM - 12PM)')).toHaveCount(0)
}

test('student (seeker) can register fully without availability', async ({ page }) => {
  await page.goto('/register')
  await page.waitForLoadState('networkidle')

  // Step 1 - Personal Info
  await page.fill('input[id="fullName"]', 'UI Student Test')
  await page.fill('input[id="email"]', `ui.student.${ts}@carsu.edu.ph`)
  await page.fill('input[id="course"]', 'BS Computer Science')
  await page.click('button:has-text("Continue")')

  // Step 2 - Role
  await page.click('button[role="radio"]:has-text("I need tutoring")')
  await page.click('button:has-text("Continue")')

  // Step 3 - Details: no Availability section, and Continue must work without it
  await assertNoAvailabilitySection(page)
  await page.selectOption('select[id*="yearLevel"]', '1st Year')
  await page.click('button:has-text("Calculus")')
  await page.click('button:has-text("Continue")')

  // Step 4 - Security (reached => availability did not block Next)
  await expect(page.locator('input[id="password"]')).toBeVisible()
  await page.fill('input[id="password"]', 'SecurePass123!')
  await page.fill('input[id="confirmPassword"]', 'SecurePass123!')
  await page.click('#termsAccepted')
  await page.click('#privacyAccepted')
  await page.click('button:has-text("Create Account")')

  // Registration succeeded -> dashboard
  await page.waitForURL('**/dashboard', { timeout: 30000 })
  await expect(page).toHaveURL(/dashboard/)
})

test('tutor can register fully without availability', async ({ page }) => {
  await page.goto('/register')
  await page.waitForLoadState('networkidle')

  // Step 1 - Personal Info
  await page.fill('input[id="fullName"]', 'UI Tutor Test')
  await page.fill('input[id="email"]', `ui.tutor.${ts}@carsu.edu.ph`)
  await page.fill('input[id="course"]', 'BS Mathematics')
  await page.click('button:has-text("Continue")')

  // Step 2 - Role
  await page.click('button[role="radio"]:has-text("I want to be a tutor")')
  await page.click('button:has-text("Continue")')

  // Step 3 - Details: no Availability section, and Continue must work without it
  await assertNoAvailabilitySection(page)
  await page.selectOption('select[id*="yearLevel"]', '2nd Year')
  await page.click('button:has-text("Calculus")')
  await page.check('input[aria-label="Beginner expertise"]')
  await page.click('button:has-text("Continue")')

  // Step 4 - Security
  await expect(page.locator('input[id="password"]')).toBeVisible()
  await page.fill('input[id="password"]', 'SecurePass123!')
  await page.fill('input[id="confirmPassword"]', 'SecurePass123!')
  await page.click('#termsAccepted')
  await page.click('#privacyAccepted')
  await page.click('button:has-text("Create Account")')

  // Registration succeeded -> dashboard
  await page.waitForURL('**/dashboard', { timeout: 30000 })
  await expect(page).toHaveURL(/dashboard/)
})