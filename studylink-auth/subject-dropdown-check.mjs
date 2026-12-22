/**
 * Temporary verification script for the Book Session Subject dropdown (deleted after use).
 * Mocks the API, opens the Subject dropdown, and measures:
 *  - open direction (below vs above the trigger) and overlap with the Tutor card
 *  - check-mark icon vs option text overlap
 *  - full visibility + internal scrollability on small phone screens
 *  - selection still works (click an option -> trigger shows it)
 */
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = 'http://localhost:5173/book-session'
const OUT = 'C:/Users/rayne/AppData/Local/Temp/subject-dropdown-check'
mkdirSync(OUT, { recursive: true })

const results = []
function log(...args) {
  const line = args.join(' ')
  results.push(line)
  console.log(line)
}

const SUBJECTS = [
  'Calculus', 'Physics', 'Data Structures', 'Algorithms', 'Web Development',
  'Programming', 'Linear Algebra', 'Statistics', 'Discrete Mathematics',
  'General Chemistry', 'Organic Chemistry', 'Physical Chemistry',
]

const tutor = {
  id: '1', userId: '1', name: 'Maria Santos', email: 'maria@carsu.edu.ph',
  course: 'BS Mathematics', role: 'tutor', subjects: SUBJECTS,
  expertise: 'intermediate', expertiseLevels: {},
  availability: {}, about: null, bio: null, hourlyRate: 250, rating: 4.8,
  reviewCount: 24, isActive: true, createdAt: '2026-01-01T00:00:00Z',
  sessionsCount: 12, profilePicture: null,
}

async function mockApi(page) {
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url())
    const p = url.pathname
    if (p.endsWith('/auth/me')) {
      return route.fulfill({ json: { user: { id: '9', email: 'student@carsu.edu.ph', fullName: 'Test Student', course: 'BS Computer Science', role: 'both', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' } } })
    }
    if (p.endsWith('/tutors/recent')) return route.fulfill({ json: [] })
    if (/\/api\/tutors\/?$/.test(p)) {
      return route.fulfill({ json: { data: [tutor], pagination: { page: 1, limit: 50, total: 1, totalPages: 1 } } })
    }
    if (p.includes('/availability/slots/')) {
      return route.fulfill({ json: { date: url.searchParams.get('date') || '', dayOfWeek: 'wed', availableSlots: [], bookedSlots: [], tutorAvailability: {} } })
    }
    return route.fulfill({ json: {} })
  })
}

async function waitForServer(page, timeoutMs = 90000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const resp = await page.goto(`${BASE}?tutorId=1`, { waitUntil: 'domcontentloaded', timeout: 5000 })
      if (resp && resp.ok()) return true
    } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 1000))
  }
  throw new Error('Dev server did not come up')
}

async function measureDropdown(page, name, { scrollTriggerNearBottom = false } = {}) {
  const trigger = page.locator('button[role="combobox"]').first()
  if (scrollTriggerNearBottom) {
    // Scroll so the trigger sits near the bottom of the viewport (little room below)
    await trigger.evaluate((el) => {
      const r = el.getBoundingClientRect()
      window.scrollBy(0, r.top - (window.innerHeight - r.height - 40))
    })
    await page.waitForTimeout(300)
  }
  await trigger.click()
  await page.waitForTimeout(500)

  const m = await page.evaluate(() => {
    const listbox = document.querySelector('[role="listbox"][data-state="open"], [role="listbox"]:not([data-state="closed"])')
    if (!listbox) return { error: 'no open listbox' }
    const lb = listbox.getBoundingClientRect()
    const trigger = document.querySelector('button[role="combobox"]')
    const tr = trigger.getBoundingClientRect()

    // Tutor card: the SectionCard containing the "Tutor" heading
    const tutorHeading = [...document.querySelectorAll('h2, h3')].find(h => h.textContent.trim() === 'Tutor')
    let tutorCard = tutorHeading
    while (tutorCard && !(tutorCard.className && String(tutorCard.className).includes('rounded-2xl'))) tutorCard = tutorCard.parentElement
    const tc = tutorCard ? tutorCard.getBoundingClientRect() : null

    const overlap = (a, b) => a && b ? Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) * (Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))) : 0

    // check-mark indicator (the span wrapping the ItemIndicator) vs item text
    const checkedItem = listbox.querySelector('[data-state="checked"]')
    let checkOverlapPx = null
    let checkInfo = null
    if (checkedItem) {
      const indicator = checkedItem.querySelector('svg')
      const text = checkedItem.lastElementChild
      if (indicator && text) {
        const ir = indicator.getBoundingClientRect()
        const tx = text.getBoundingClientRect()
        checkOverlapPx = Math.round(overlap(ir, tx))
        checkInfo = { indicatorLeft: Math.round(ir.left), textLeft: Math.round(tx.left), indicatorVisible: ir.width > 0 && ir.height > 0 }
      }
    }

    // internal viewport scrollability
    const viewport = listbox.querySelector('[data-radix-select-viewport]')
    const vp = viewport ? {
      scrollHeight: viewport.scrollHeight,
      clientHeight: viewport.clientHeight,
      scrollable: viewport.scrollHeight > viewport.clientHeight + 1,
      canScrollToBottom: (() => { viewport.scrollTop = viewport.scrollHeight; const ok = viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 2; viewport.scrollTop = 0; return ok })(),
    } : null

    const itemRects = [...listbox.querySelectorAll('[role="option"]')].map(o => o.getBoundingClientRect())
    const clippedItems = itemRects.filter(r => r.bottom > lb.bottom + 1 || r.top < lb.top - 1).length

    return {
      side: lb.top > tr.bottom - 2 ? 'below' : (lb.bottom < tr.top + 2 ? 'above' : 'overlapping'),
      triggerBottom: Math.round(tr.bottom),
      listbox: { top: Math.round(lb.top), bottom: Math.round(lb.bottom), height: Math.round(lb.height) },
      viewportH: window.innerHeight,
      fullyInViewport: lb.top >= -1 && lb.bottom <= window.innerHeight + 1,
      overlapsTutorCardPx: Math.round(overlap(lb, tc)),
      tutorCard: tc ? { top: Math.round(tc.top), bottom: Math.round(tc.bottom) } : null,
      checkOverlapPx, checkInfo,
      viewport: vp,
      clippedItems,
      itemCount: itemRects.length,
    }
  })

  log(`\n=== ${name}${scrollTriggerNearBottom ? ' (trigger near bottom)' : ''} ===`)
  if (m.error) { log('  ERROR:', m.error); return m }
  log(`  side: ${m.side} | trigger bottom=${m.triggerBottom} listbox=[${m.listbox.top}..${m.listbox.bottom}] h=${m.listbox.height} viewport=${m.viewportH}`)
  log(`  fully in viewport: ${m.fullyInViewport} | overlap with Tutor card: ${m.overlapsTutorCardPx}px (card ${m.tutorCard ? `[${m.tutorCard.top}..${m.tutorCard.bottom}]` : 'n/a'})`)
  log(`  check icon overlap with text: ${m.checkOverlapPx === null ? 'no checked item/indicator found' : m.checkOverlapPx + 'px' + (m.checkInfo ? ` ${JSON.stringify(m.checkInfo)}` : '')}`)
  log(`  internal viewport: ${m.viewport ? `scrollable=${m.viewport.scrollable} (${m.viewport.scrollHeight}>${m.viewport.clientHeight}) canScrollToBottom=${m.viewport.canScrollToBottom}` : 'NONE'}`)
  log(`  items=${m.itemCount} clipped=${m.clippedItems}`)
  await page.screenshot({ path: `${OUT}/${name.replace(/[^a-z0-9]+/gi, '-')}${scrollTriggerNearBottom ? '-nearbottom' : ''}.png` })
  return m
}

async function run(browser, name, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  log(`\n########## ${name} (${width}x${height}) ##########`)

  await mockApi(page)
  await waitForServer(page)
  await page.waitForSelector('button[role="combobox"]', { timeout: 20000 })
  await page.waitForTimeout(400)

  const m1 = await measureDropdown(page, `${name} default`)

  // selection still works: choose "Physics", reopen, verify trigger value + checked state styling
  await page.locator('[role="option"]', { hasText: 'Physics' }).first().click()
  await page.waitForTimeout(300)
  const triggerText = await page.locator('button[role="combobox"]').first().innerText()
  log(`  after selecting Physics -> trigger shows: "${triggerText.trim()}"`)
  await page.locator('button[role="combobox"]').first().click()
  await page.waitForTimeout(400)
  const checkedStyle = await page.evaluate(() => {
    const item = document.querySelector('[role="listbox"] [data-state="checked"]')
    if (!item) return null
    const cs = getComputedStyle(item)
    const svg = item.querySelector('svg')
    const text = item.lastElementChild
    let overlapPx = null
    if (svg && text) {
      const a = svg.getBoundingClientRect(), b = text.getBoundingClientRect()
      overlapPx = Math.round(Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) * Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)))
    }
    return { bg: cs.backgroundColor, color: cs.color, hasSvgIcon: !!svg, iconTextOverlapPx: overlapPx }
  })
  log(`  checked item style: ${JSON.stringify(checkedStyle)}`)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)

  // near-bottom case: little room below -> should open upward
  await measureDropdown(page, `${name}`, { scrollTriggerNearBottom: true })

  await context.close()
  return m1
}

const browser = await chromium.launch()
try {
  await run(browser, 'phone360x640', 360, 640)
  await run(browser, 'phone360x740', 360, 740)
  await run(browser, 'phone390x844', 390, 844)
  await run(browser, 'desktop1280', 1280, 900)
  log('\nDONE')
} finally {
  await browser.close()
}