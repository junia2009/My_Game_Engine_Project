import { test, expect } from '@playwright/test'
import { demo, Match, decodeGame, issue } from '../src/game/rules'
import { encodeScene, parseScene } from '../src/scene'
import { pathToFileURL } from 'node:url'

test('rules, contact, pathfinding and clock events', () => {
  const m = new Match(demo)
  m.move(-9)
  expect(m.pos).toBe(31)
  m.move(-9)
  expect(m.pos).toBe(31)
  m.move(-1)
  expect(m.score).toBe(100)
  m.time = 9000
  m.move(1)
  m.move(1)
  expect(m.score).toBe(400)
  const bot = new Match(demo)
  for (let i = 0; i < 6; i++) bot.tick(650)
  expect(bot.hp).toBe(2)
  bot.tick(500)
  expect(bot.hp).toBe(2)
  bot.tick(1200)
  expect(bot.hp).toBe(1)
  bot.time = 10100
  bot.tick(150)
  expect(bot.freeze).toBeGreaterThan(0)
  bot.tick(2000)
  expect(bot.result).toBe('lose')
  const timer = new Match(demo)
  timer.tick(60001)
  expect(timer.result).toBe('lose')
})
test('editable project roundtrip, unreachable tiles and invalid nodes', () => {
  expect(parseScene(encodeScene([], 1, undefined, demo)).game).toEqual(demo)
  expect(issue(demo)).toBe('')
  expect(issue({ ...demo, map: 'PC'.padEnd(81, '.') })).toBe('')
  expect(issue({ ...demo, map: 'P#C######'.padEnd(81, '#') })).toContain('到達')
  for (const bad of [
    { map: 'P' },
    { hp: -1 },
    { rules: [{ ...demo.rules[0], yes: 'constructor' }] },
    { rules: Array(14).fill(demo.rules[0]) },
  ])
    expect(() => decodeGame({ ...demo, ...bad })).toThrow()
})
test('editor, sandbox and downloaded offline game share the same win condition', async ({
  page,
  context,
}, info) => {
  test.setTimeout(150000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('dialog', (d) => d.accept())
  await page.setViewportSize({ width: 1200, height: 800 })
  await page.goto('/')
  await page.click('#creatorBtn')
  await expect(page.locator('#board button')).toHaveCount(81)
  await page.screenshot({ path: info.outputPath('create.jpg'), quality: 88 })
  const game = page.frameLocator('#tester iframe')
  // Allow time for screenshot capture on software-rendered WebGL.
  await page.fill('#health', '9')
  await page.fill('#speed', '1500')
  await page.click('#preview')
  await game.locator('#go').click()
  await expect(game.locator('#cover')).toBeHidden()
  await page.waitForTimeout(280)
  await page.screenshot({ path: info.outputPath('run.jpg'), quality: 88 })
  await game.locator('#pause').click()
  await expect(game.locator('#message')).toHaveText('PAUSE')
  await page.click('#finishTest')
  await page.fill('#nameGame', 'Orbit </script> <b>01</b>')
  await page.locator('[data-node=when]').last().selectOption('always')
  await page.locator('[data-node=yes]').first().selectOption('bonus')
  await page.locator('[data-node=no]').first().selectOption('bonus')
  await page.locator('#board button').nth(39).click()
  await page.click('#preview')
  await game.locator('#go').click()
  await game.locator('[data-step="-1"]').click()
  await expect(game.locator('#message')).toHaveText('CLEAR')
  await expect(game.locator('#score')).toContainText('00300')
  await page.click('#finishTest')
  const dl = page.waitForEvent('download')
  await page.click('#publish')
  const path = info.outputPath('game.html')
  await (await dl).saveAs(path)
  await page.click('#done')
  await page.click('#save')
  await page.reload()
  await expect(page.locator('#mode')).toHaveText('EDIT')
  await page.click('#load')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.click('#creatorBtn')
  await expect(page.locator('#nameGame')).toHaveValue(
    'Orbit </script> <b>01</b>',
  )
  await expect(page.locator('#board button').nth(39)).toHaveAttribute(
    'data-tile',
    'C',
  )
  expect(
    await page
      .locator('#creator')
      .evaluate((e) => e.scrollWidth <= e.clientWidth),
  ).toBe(true)
  await context.setOffline(true)
  await page.goto(pathToFileURL(path).href)
  await expect(page.locator('h1')).toHaveText('Orbit </script> <b>01</b>')
  await page.click('#go')
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('#message')).toHaveText('CLEAR')
  await expect(page.locator('#score')).toContainText('00300')
  await page.click('#go')
  await expect(page.locator('#score')).toContainText('00000')
  expect(errors).toEqual([])
})

test('standalone example starts and all eight crystals can be collected', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/lumen.html')
  await expect(page.locator('h1')).toHaveText('LUMEN RUN')
  await page.click('#go')
  await page.waitForTimeout(250)
  await page.screenshot({ path: info.outputPath('phone.jpg'), quality: 90 })
  await expect(page.locator('#count')).toHaveText('◆ 0 / 8')
  const m = new Match(demo)
  // Traverse a complete valid path while enemies move on their own timer.
  for (const key of 'ULRRUUURRRLLLLLLLLDDDDDDDDRRRRRRRRUUUU') {
    m.move(({ L: -1, R: 1, U: -9, D: 9 } as Record<string, number>)[key])
    m.tick(145)
  }
  expect(m.result).toBe('win')
  expect(m.score).toBe(800)
})

test('landscape layout and touch controls', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  })
  await page.goto('/lumen.html')
  await page.tap('#go')
  await page.tap('[data-step="-9"]')
  await page.tap('[data-step="-1"]')
  await expect(page.locator('#score')).toContainText('00100')
  for (const target of ['canvas', '#pause', '#pad']) {
    const box = await page.locator(target).boundingBox()
    expect(box!.y).toBeGreaterThanOrEqual(0)
    expect(box!.y + box!.height).toBeLessThanOrEqual(391)
  }
  await page.close()
})
