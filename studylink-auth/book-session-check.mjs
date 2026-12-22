/**
 * Temporary UI verification script for the Book Session "Date & Time" card (deleted after use).
 * Mocks the API, then checks date-chip sizing/centering/padding, duration selector border,
 * Start Time placeholder + slots, label alignment, and horizontal overflow at
 * desktop + small phone widths. Saves screenshots and measurements.
 */
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = 'http://localhost:5173/book-session'
const OUT = 'C:/Users/rayne/AppData/Local/Temp/book-session-check'
mkdirSync(OUT, { recursive: true })

const results = []
function log(...args) {
  const line = args.join(' ')
  results.push(line)
  console.log(line)
}

const tutor = {
  id: '1', userId: '1', name: 'Maria Santos', email: 'maria@carsu.edu.ph',
  course: 'BS Mathematics', role: 'tutor', subjects: ['Calculus', 'Physics'],
  expertise: 'intermediate', expertiseLevels: { Calculus: 'intermediate', Physics: 'intermediate' },
  availability: {}, about: null, bio: null, hourlyRate: 250, rating: 4.8,
  reviewCount: 24, isActive: true, createdAt: '2026-01-01T00:00:00Z',
  sessionsCount: 12, profilePicture: null,
}

const slots = []
for (let h = 8; h < 12; h++) for (const m of [0, 30]) slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)
for (let h = 12; h < 17; h++) for (const m of [0, 30]) slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)
for (const t of ['18:00', '18:30', '19:00', '19:30', '20:00', '20:30']) slots.push(t)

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
      return route.fulfill({ json: { date: url.searchParams.get('date') || '', dayOfWeek: 'wed', availableSlots: slots, bookedSlots: [], tutorAvailability: { morning: true, afternoon: true, evening: true } } })
    }
    return route.fulfill({ json: {} })
  })
}

async function waitForServer(page, timeoutMs = 60000) {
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

async function screenshotCard(page, name) {
  const handle = await page.evaluateHandle(() => {
    const h = [...document.querySelectorAll('h2')].find(x => x.textContent.includes('Date & Time'))
    if (!h) return null
    let el = h
    while (el && !(el.className && String(el.className).includes('rounded-2xl'))) el = el.parentElement
    return el
  })
  const el = handle.asElement()
  if (el) await el.screenshot({ path: `${OUT}/${name}.png` })
  else log(`  [${name}] could not locate Date & Time card`)
}

async function measure(page, name) {
  const m = await page.evaluate(() => {
    const strip = document.querySelector('[aria-label="Available dates"]')
    const cs = getComputedStyle(strip)
    const chips = [...strip.querySelectorAll('button')]
    const rects = chips.map(c => c.getBoundingClientRect())
    const widths = [...new Set(rects.map(r => Math.round(r.width * 10) / 10))]
    const heights = [...new Set(rects.map(r => Math.round(r.height * 10) / 10))]

    // scroll to each end and measure real gaps to the scroller padding-box edge
    strip.scrollLeft = 0
    const firstGap = chips[0].getBoundingClientRect().left - strip.getBoundingClientRect().left
    strip.scrollLeft = strip.scrollWidth
    const lastGap = strip.getBoundingClientRect().right - chips[chips.length - 1].getBoundingClientRect().left - chips[chips.length - 1].getBoundingClientRect().width
    strip.scrollLeft = 0

    // inner row centering (desktop): row box vs scroller content box
    const row = strip.firstElementChild
    const rowRect = row.getBoundingClientRect()
    const stripRect = strip.getBoundingClientRect()
    const leftSpace = rowRect.left - stripRect.left
    const rightSpace = stripRect.right - rowRect.right

    // labels
    const labels = [...document.querySelectorAll('label')].map(l => ({
      text: l.textContent.trim().slice(0, 15),
      left: Math.round(l.getBoundingClientRect().left),
      bottom: Math.round(l.getBoundingClientRect().bottom),
    }))

    // duration group
    const btn60 = [...document.querySelectorAll('button')].find(b => b.textContent.includes('60 min'))
    let dur = null
    if (btn60) {
      const root = btn60.parentElement
      const rcs = getComputedStyle(root)
      const rootRect = root.getBoundingClientRect()
      const btnRect = btn60.getBoundingClientRect()
      const sub = btn60.querySelector('div > span:last-child')
      dur = {
        border: rcs.borderTopWidth + ' ' + rcs.borderTopStyle,
        borderColor: rcs.borderTopColor,
        padding: rcs.paddingTop + '/' + rcs.paddingRight + '/' + rcs.paddingBottom + '/' + rcs.paddingLeft,
        fillToBorderGap: Math.round((btnRect.left - rootRect.left) * 10) / 10,
        optionWidths: [...root.querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().width)),
        subLabelDisplay: sub ? getComputedStyle(sub).display : 'none',
        subLabelVisible: sub ? sub.getBoundingClientRect().height > 0 : false,
        rootWidth: Math.round(rootRect.width),
      }
    }

    // start time area
    const startLabel = labels.find(l => l.text === 'Start Time')
    const timeGroup = document.querySelector('[aria-label="Available time slots"]')
    const placeholder = [...document.querySelectorAll('p')].find(p => /see available times|No available slots/.test(p.textContent))

    return {
      chipCount: chips.length, widths, heights,
      padding: `${cs.paddingLeft} ${cs.paddingTop} ${cs.paddingRight} ${cs.paddingBottom}`,
      firstGap: Math.round(firstGap * 10) / 10,
      lastGap: Math.round(lastGap * 10) / 10,
      centering: { leftSpace: Math.round(leftSpace), rightSpace: Math.round(rightSpace), scrollable: strip.scrollWidth > strip.clientWidth },
      labels,
      startLabelToContent: timeGroup ? Math.round(timeGroup.getBoundingClientRect().top - startLabel.bottom) : (placeholder ? Math.round(placeholder.getBoundingClientRect().top - startLabel.bottom) : null),
      placeholderText: placeholder ? placeholder.textContent.trim() : null,
      slotCount: timeGroup ? timeGroup.querySelectorAll('button[role="radio"]').length : 0,
      dur,
      pageOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    }
  })

  log(`\n=== ${name} ===`)
  log(`  chips: count=${m.chipCount} widths=${m.widths.join('/')}px heights=${m.heights.join('/')}px (all equal: ${m.widths.length === 1 && m.heights.length === 1})`)
  log(`  scroller padding (L/T/R/B): ${m.padding}`)
  log(`  first chip gap from scroller edge: ${m.firstGap}px; last chip gap: ${m.lastGap}px`)
  log(`  row centering: left=${m.centering.leftSpace}px right=${m.centering.rightSpace}px scrollable=${m.centering.scrollable} (even: ${Math.abs(m.centering.leftSpace - m.centering.rightSpace) <= 2 || m.centering.scrollable})`)
  log(`  labels left edges: ${m.labels.map(l => `${l.text}=${l.left}`).join(' ')}`)
  log(`  Start Time: gap label->content=${m.startLabelToContent}px placeholder="${m.placeholderText}" visibleSlots=${m.slotCount}`)
  if (m.dur) {
    log(`  duration: border=${m.dur.border} color=${m.dur.borderColor} padding(T/R/B/L)=${m.dur.padding}`)
    log(`  duration: option widths=${m.dur.optionWidths.join('/')}px fill-to-border gap=${m.dur.fillToBorderGap}px (equal: ${new Set(m.dur.optionWidths).size === 1})`)
    log(`  duration: subLabel display=${m.dur.subLabelDisplay} visible=${m.dur.subLabelVisible} rootWidth=${m.dur.rootWidth}px`)
  }
  log(`  page horizontal overflow: ${m.pageOverflow ? 'YES — PROBLEM' : 'no'}`)
  return m
}

async function run(browser, name, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  log(`\n########## ${name} (${width}x${height}) ##########`)

  await mockApi(page)
  await waitForServer(page)
  await page.waitForSelector('[aria-label="Available dates"]', { timeout: 15000 })
  await page.waitForTimeout(600)

  // State 1: tutor selected (via ?tutorId=1), no date yet -> Start Time should show placeholder
  await screenshotCard(page, `${name}-1-initial`)
  await measure(page, `${name} initial (no date)`)

  // State 2: select first date chip -> slots should render
  const chip = page.locator('[aria-label="Available dates"] button').first()
  await chip.click()
  await page.waitForTimeout(900)
  await screenshotCard(page, `${name}-2-date-selected`)
  const m2 = await measure(page, `${name} date selected`)
  if (m2.slotCount === 0) log('  !! WARNING: no time slots rendered after date selection')

  // State 3: select a time slot -> selected chip glow + summary
  const slotBtn = page.locator('[aria-label="Available time slots"] button[role="radio"]:not([disabled])').first()
  if (await slotBtn.count()) {
    await slotBtn.click()
    await page.waitForTimeout(500)
    await screenshotCard(page, `${name}-3-time-selected`)
    const glow = await page.evaluate(() => {
      const strip = document.querySelector('[aria-label="Available dates"]')
      const sel = [...strip.querySelectorAll('button')].find(b => b.getAttribute('aria-pressed') === 'true')
      if (!sel) return null
      const cs = getComputedStyle(sel)
      const r = sel.getBoundingClientRect()
      const sr = strip.getBoundingClientRect()
      return { boxShadow: cs.boxShadow.slice(0, 60), borderColor: cs.borderTopColor, topRoom: Math.round(r.top - sr.top), bottomRoom: Math.round(sr.bottom - r.bottom) }
    })
    if (glow) log(`  selected chip: border=${glow.borderColor} shadow=${glow.boxShadow}... roomTop=${glow.topRoom}px roomBottom=${glow.bottomRoom}px`)
  }

  await page.screenshot({ path: `${OUT}/${name}-fullpage.png`, fullPage: true })
  await context.close()
}

const browser = await chromium.launch()
try {
  await run(browser, 'desktop1280', 1280, 900)
  await run(browser, 'phone360', 360, 740)
  await run(browser, 'phone390', 390, 844)
  log('\nDONE')
} finally {
  await browser.close()
}