/**
 * Motion evidence for one item: runs a JSON list of actions in a real browser and, for steps with "film",
 * writes a contact sheet of the frames the browser actually painted (CDP screencast), read left to right,
 * top to bottom. Static screenshots and audits are scripts/check-item.mjs.
 *
 *   node scripts/film.mjs filter-toolbar --steps .scratch/pass2/steps.json --base http://localhost:5201
 *
 *   [{"click":"role=button[name='Add filter']","film":"open","ms":500},
 *    {"hover":"css"}, {"press":"Escape"}, {"fill":["css","text"]}, {"focus":"css"},
 *    {"drag":["css",120,0]}, {"viewport":[375,800]}, {"wait":300}, {"shot":"after"}, {"text":"css"}]
 *
 * Selectors are Playwright selectors. Flags: --width 1024, --height 800, --theme light|dark,
 * --density compact|comfortable, --reduced, --touch, --out .scratch/film.
 */
import { chromium } from '@playwright/test'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const at = args.indexOf(`--${name}`)
  return at < 0 ? fallback : args[at + 1]
}
const has = (name) => args.includes(`--${name}`)
const names = (args[0] ?? '').split(',').filter((n) => n && !n.startsWith('--'))
if (!names.length || !flag('steps')) throw new Error('usage: node scripts/film.mjs <name> --steps file.json')
const base = flag('base', 'http://localhost:5173')
const root = flag('out', '.scratch/film')
const steps = JSON.parse(readFileSync(flag('steps'), 'utf8').replace(/^\uFEFF/, ''))

const url = (name, theme) => {
  const query = new URLSearchParams({ theme })
  if (has('reduced')) query.set('motion', 'reduced')
  if (flag('density')) query.set('density', flag('density'))
  if (flag('view')) query.set('view', flag('view'))
  return `${base}/#/preview/${name}?${query}`
}

async function open(page, name, theme) {
  await page.goto('about:blank')
  await page.goto(url(name, theme))
  await page.waitForFunction(() => document.querySelector('main') && !document.querySelector('[data-preview-loading]'), null, { timeout: 60_000 })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(800)
}

/** Frames the compositor actually produced while `act` ran, tiled into one image. */
async function film(page, cdp, file, ms, act) {
  const frames = []
  const onFrame = (frame) => {
    frames.push({ data: frame.data, at: frame.metadata.timestamp })
    cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {})
  }
  cdp.on('Page.screencastFrame', onFrame)
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 })
  try {
    await page.waitForTimeout(80)
    await act()
    await page.waitForTimeout(ms)
  } finally {
    // A failed action must not leave the recording on, or every later film in the run fails too.
    await cdp.send('Page.stopScreencast')
    cdp.off('Page.screencastFrame', onFrame)
  }
  const max = 20
  const picked = frames.length <= max ? frames : Array.from({ length: max }, (_, i) => frames[Math.round((i * (frames.length - 1)) / (max - 1))])
  if (!picked.length) return { frames: 0 }
  const dir = `${file}.frames`
  mkdirSync(dir, { recursive: true })
  picked.forEach((frame, i) => writeFileSync(join(dir, `${String(i).padStart(3, '0')}.png`), Buffer.from(frame.data, 'base64')))
  const size = page.viewportSize()
  const tileWidth = Math.min(480, size.width)
  const columns = size.width > 700 ? 4 : 5
  const made = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-reinit_filter', '0', '-framerate', '1', '-i', join(dir, '%03d.png'), '-vf', `scale=${tileWidth}:-1,format=rgb24,tile=${columns}x${Math.ceil(picked.length / columns)}:padding=6:color=magenta`, '-frames:v', '1', `${file}.png`])
  if (made.status === 0) rmSync(dir, { recursive: true, force: true })
  const span = frames.length > 1 ? Math.round((frames.at(-1).at - frames[0].at) * 1000) : 0
  return { frames: frames.length, shown: picked.length, spanMs: span, sheet: made.status === 0 ? `${file}.png` : dir }
}

async function run(page, cdp, step, dir, log) {
  const at = (selector) => page.locator(selector).first()
  const act = async () => {
    if (step.click) await at(step.click).click({ timeout: 4000 })
    else if (step.hover) await at(step.hover).hover({ timeout: 4000 })
    else if (step.focus) await at(step.focus).focus({ timeout: 4000 })
    else if (step.press) await page.keyboard.press(step.press)
    else if (step.fill) await at(step.fill[0]).fill(step.fill[1], { timeout: 4000 })
    else if (step.drag) {
      const box = await at(step.drag[0]).boundingBox()
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.down()
      await page.mouse.move(box.x + box.width / 2 + step.drag[1], box.y + box.height / 2 + step.drag[2], { steps: 12 })
      await page.mouse.up()
    } else if (step.viewport) await page.setViewportSize({ width: step.viewport[0], height: step.viewport[1] })
  }
  if (step.film) log.push({ film: step.film, ...(await film(page, cdp, join(dir, step.film), step.ms ?? 500, act)) })
  else {
    await act()
    await page.waitForTimeout(step.wait ?? (step.shot || step.text ? 0 : 250))
  }
  if (step.shot) await page.screenshot({ path: join(dir, `${step.shot}.png`) })
  if (step.text) log.push({ text: step.text, value: await at(step.text).innerText({ timeout: 4000 }) })
}

const browser = await chromium.launch()
const report = []
for (const name of names) {
  const dir = join(root, name)
  mkdirSync(dir, { recursive: true })
  const context = await browser.newContext({ viewport: { width: Number(flag('width', '1024')), height: Number(flag('height', '800')) }, reducedMotion: has('reduced') ? 'reduce' : 'no-preference', hasTouch: has('touch') })
  const page = await context.newPage()
  const errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  const result = { name, errors, log: [] }
  try {
    const cdp = await context.newCDPSession(page)
    await open(page, name, flag('theme', 'light'))
    for (const [index, step] of steps.entries()) {
      try {
        await run(page, cdp, step, dir, result.log)
      } catch (error) {
        result.log.push({ failedStep: index, step, error: error.message.split('\n')[0] })
      }
    }
  } catch (error) {
    result.failed = error.message.split('\n')[0]
  }
  await context.close()
  report.push(result)
}
await browser.close()
console.log(JSON.stringify(report, null, 1))
