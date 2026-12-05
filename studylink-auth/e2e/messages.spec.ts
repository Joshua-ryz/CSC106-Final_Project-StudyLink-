/**
 * Messages E2E Tests - Visual Tests Only
 * Captures screenshots at 390x740 for verification
 */
import { test, expect } from '@playwright/test'

const TEST_USER = {
  email: 'john_tutee@carsu.edu.ph',
  password: 'password123',
}

async function loginAsTutee(page) {
  // Clear cookies to avoid token conflicts
  await page.context().clearCookies()

  await page.goto('/login')
  await page.waitForLoadState('networkidle')

  await page.fill('input[placeholder="student@carsu.edu.ph"]', TEST_USER.email)
  await page.fill('input[placeholder="Enter your password"]', TEST_USER.password)
  await page.click('button:has-text("Sign In")')

  // Wait for redirect to dashboard
  await page.waitForURL('**/dashboard', { timeout: 60000 })
  await page.waitForLoadState('networkidle', { timeout: 30000 })
}

test.describe('Messages layout at 390x740 (visual)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 740 })
    await loginAsTutee(page)
  })

  test('list view screenshot', async ({ page }) => {
    await page.goto('/messages')
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: 'test-results/messages-list.png', fullPage: true })
  })

  test('no results search screenshot', async ({ page }) => {
    await page.goto('/messages')
    await page.waitForLoadState('networkidle')

    const searchInput = page.locator('input[placeholder="Search conversations..."]')
    await searchInput.fill('nonexistentquery')
    await page.waitForTimeout(300)

    await page.screenshot({ path: 'test-results/messages-no-results.png', fullPage: true })
  })

  test('chat view screenshot', async ({ page }) => {
    await page.goto('/messages')
    await page.waitForLoadState('networkidle')

    const conversations = page.locator('ul[role="list"] > li')
    const count = await conversations.count()

    if (count > 0) {
      await conversations.first().click()
      await page.waitForLoadState('networkidle')
      await page.screenshot({ path: 'test-results/messages-chat.png', fullPage: true })
    }
  })

  test('view profile screenshot', async ({ page }) => {
    await page.goto('/tutor/1') // Try to open a tutor profile
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: 'test-results/tutor-profile.png', fullPage: true })
  })
})