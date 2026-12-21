/**
 * Temporary UI verification script (deleted after use).
 * Walks the SignUp flow at desktop + 360px mobile, checks for
 * heading/border overlap, spacing, horizontal overflow, chip layout,
 * and saves screenshots.
 */
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = 'http://localhost:5173/register'
const OUT = 'C:/Users/rayne/AppData/Local/Temp/ui-check'
mkdirSync(OUT, { recursive: true })

const results = []
function log(...args) {
  const line = args.join(' ')
  results.push(line)
  console.log(line)
}

async function waitForServer(page, timeoutMs = 45000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const resp = await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 5000 })
      if (resp && resp.ok()) return true
    } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 1000))
  }
  throw new Error('Dev server did not come up')
}

async function overflowCheck(page, label) {
  const m = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }))
  const over = m.scrollWidth > m.innerWidth + 1 || m.bodyScrollWidth > m.innerWidth + 1
  log(`  [${label}] horizontal overflow: ${over ? `YES (${m.scrollWidth} > ${m.innerWidth})` : 'no'}`)
  return !over
}

async function runViewport(browser, name, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  log(`\n=== ${name} (${width}x${height}) ===`)

  await waitForServer(page)
  await page.waitForTimeout(400)

  // ---------- STEP 1 ----------
  await page.fill('#fullName', 'Test User')
  await page.fill('#email', 'testuser@carsu.edu.ph')
  await page.fill('#course', 'BS Computer Science')
  await page.screenshot({ path: `${OUT}/${name}-step1.png` })
  await overflowCheck(page, `${name} step1`)
  await page.click('button:has-text("Continue")')
  await page.waitForTimeout(500)

  // ---------- STEP 2 ----------
  await page.click('button[aria-label="Both"]')
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}/${name}-step2.png` })
  await overflowCheck(page, `${name} step2`)
  await page.click('button:has-text("Continue")')
  await page.waitForTimeout(600)

  // ---------- STEP 3 ----------
  const studentBox = page.locator('[data-error-path="subjectsNeedHelp"]')
  const tutorBox = page.locator('[data-error-path="subjectsCanTutor"]')
  const studentHeading = page.locator('#student-details-heading')
  const tutorHeading = page.locator('#tutor-details-heading')

  // Heading inside box? (heading top must be strictly below box top border, and left inside)
  for (const [label, box, heading] of [
    ['Student', studentBox, studentHeading],
    ['Tutor', tutorBox, tutorHeading],
  ]) {
    const b = await box.boundingBox()
    const h = await heading.boundingBox()
    if (!b || !h) { log(`  [${label}] MISSING box/heading`); continue }
    const insideTop = h.y >= b.y + 4          // not straddling the top border
    const insideLeft = h.x >= b.x + 4         // not outside the left border
    const padTop = +(h.y - b.y).toFixed(1)
    log(`  [${label}] heading inside box: top=${insideTop} left=${insideLeft} (heading sits ${padTop}px below box top edge)`)
  }

  // Gap between intro subtitle and the college block
  const gaps = await page.evaluate(() => {
    const container = document.querySelector('[data-error-path="subjectsNeedHelp"]').parentElement
    const subtitle = container.querySelector('p')
    const college = container.querySelector('[data-error-path="college"]')
    const s = subtitle.getBoundingClientRect()
    const c = college.getBoundingClientRect()
    // gap from subtitle bottom to the college LABEL top
    const label = college.querySelector('label').getBoundingClientRect()
    return { subtitleToBlock: +(c.top - s.bottom).toFixed(1), subtitleToLabel: +(label.top - s.bottom).toFixed(1) }
  })
  log(`  [spacing] intro -> college block: ${gaps.subtitleToBlock}px; intro -> college label: ${gaps.subtitleToLabel}px`)

  // Fill step-3 fields so we can advance: year level, subjects, availability, expertise
  await page.selectOption('#yearLevel', '3rd Year')
  await studentBox.locator('button[aria-label="Select Calculus"]').click()
  await tutorBox.locator('button[aria-label="Select Physics"]').click()
  await studentBox.locator('label:has-text("Morning (8AM - 12PM)")').click()
  await tutorBox.locator('label:has-text("Afternoon (1PM - 5PM)")').click()
  await tutorBox.locator('label:has-text("Beginner")').click()
  await page.waitForTimeout(400)

  // Subject chip layout: columns (distinct lefts), chip sizes, selected-state text fit
  const chipInfo = await page.evaluate(() => {
    const box = document.querySelector('[data-error-path="subjectsNeedHelp"]')
    const listbox = box.querySelector('[role="listbox"]')
    const chips = [...listbox.querySelectorAll('button')]
    const lefts = new Set(chips.map(c => Math.round(c.getBoundingClientRect().left)))
    const rects = chips.map(c => c.getBoundingClientRect())
    const widths = [...new Set(rects.map(r => Math.round(r.width)))]
    const minH = Math.round(Math.min(...rects.map(r => r.height)))
    const maxH = Math.round(Math.max(...rects.map(r => r.height)))
    // any chip whose text overflows its own box?
    const overflowing = chips.filter(c => c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 1).length
    return { chipCount: chips.length, columns: lefts.size, widths, minH, maxH, overflowing }
  })
  log(`  [chips] count=${chipInfo.chipCount} columns=${chipInfo.columns} widths=${chipInfo.widths.join('/')}px height=${chipInfo.minH}-${chipInfo.maxH}px textOverflowingChips=${chipInfo.overflowing}`)

  await page.screenshot({ path: `${OUT}/${name}-step3-top.png` })
  await page.screenshot({ path: `${OUT}/${name}-step3-full.png`, fullPage: true })
  await overflowCheck(page, `${name} step3`)

  await page.click('button:has-text("Continue")')
  await page.waitForTimeout(600)

  // ---------- STEP 4 ----------
  const onStep4 = await page.locator('#password').count()
  if (!onStep4) {
    log('  [step4] DID NOT REACH step 4 — step 3 validation blocked navigation')
    const errs = await page.locator('[role="alert"]').allTextContents()
    log('  [step4] alerts:', JSON.stringify(errs))
  } else {
    await page.fill('#password', 'TestPass123!')
    await page.fill('#confirmPassword', 'TestPass123!')
    await page.click('#termsAccepted')
    await page.click('#privacyAccepted')
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${OUT}/${name}-step4.png` })
    await overflowCheck(page, `${name} step4`)
  }

  await context.close()
}

const browser = await chromium.launch()
try {
  await runViewport(browser, 'desktop', 1280, 900)
  await runViewport(browser, 'mobile360', 360, 740)
  log('\nDONE')
} finally {
  await browser.close()
}