import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { checkIsland, Flight, layout, interpret } from '../src/game/genesis'
import { demo } from '../src/game/rules'
import { buildIsland, defaults, dispose, type Placement } from '../src/island'
import { parseScene, encodeScene } from '../src/scene'

test('landscape edits, language presets, placement and bounds roundtrip', () => {
  const settings = {
    ...defaults,
    actors: layout(demo),
    strokes: [{ x: 0, z: 0, r: 5, delta: 1.5 }],
  }
  expect(interpret('夕方、高い山、シード１２３')).toEqual({
    hour: 17.5,
    relief: 16,
    seed: 123,
  })
  expect(interpret('わからない')).toEqual({})
  expect(parseScene(encodeScene([], 2, settings, demo)).world).toEqual(settings)
  expect(() =>
    parseScene(encodeScene([], 2, { ...settings, actors: [] })),
  ).toThrow()
  expect(() =>
    parseScene(
      encodeScene([], 2, {
        ...settings,
        strokes: Array(81).fill(settings.strokes[0]),
      }),
    ),
  ).toThrow()
  const island = buildIsland(settings)
  expect(island.height(0, 0)).toBeCloseTo(1.5)
  expect(checkIsland(island, settings.actors, demo)).toBe('')
  expect(
    checkIsland(
      island,
      [
        { kind: 'P', x: 0, z: 0 },
        { kind: 'C', x: 37, z: 37 },
      ],
      demo,
    ),
  ).not.toBe('')
  dispose(island.group)
})
test('3D contacts share conditional scoring, HP, freeze and win actions', () => {
  const land = { height: () => 0, barriers: [] }
  const actors: Placement[] = [
    { kind: 'P', x: 0, z: 0 },
    { kind: 'E', x: 1, z: 0 },
    { kind: 'C', x: 0, z: -2 },
  ]
  const f = new Flight(land, actors, demo)
  f.advance(0.2, 0, 0)
  expect(f.state.hp).toBe(2)
  f.state.hp = 1
  f.state.time = 10050
  f.advance(0.1, 0, 0)
  expect(f.state.freeze).toBeGreaterThan(0)
  f.advance(0.16, 0, -1)
  f.advance(0.12, 0, -1)
  expect(f.state.score).toBe(300)
  expect(f.state.result).toBe('win')
})
test('island editing, preview and standalone export offline', async ({
  page,
  context,
}, info) => {
  test.setTimeout(300000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.setViewportSize({ width: 1060, height: 780 })
  await page.goto('/')
  await page.click('#world')
  await page.click('#lite')
  await page.click('#gen')
  await page.click('[data-paint="+"]')
  await page.mouse.click(300, 330)
  await expect(page.locator('#tip')).toContainText('標高')
  await page.click('[data-paint="C"]')
  await page.mouse.click(530, 306)
  await expect(page.locator('#tip')).toContainText('1単位以上')
  await page.mouse.click(530, 348)
  await expect(page.locator('#tip')).toContainText('X 0　Z -1.5')
  await page.fill('#phrase', '夕方、高い山、シード１２３')
  await page.click('#applyWords')
  await expect(page.locator('#tip')).toContainText('123')
  await page.screenshot({ path: info.outputPath('genesis.jpg'), quality: 88 })
  await page.click('#islePlay')
  const game = page.frameLocator('#isleTest iframe')
  await game.locator('#start').click({ timeout: 35000 })
  await expect(game.locator('#hud')).toContainText('/9')
  await page.click('#quitTest')
  const dl = page.waitForEvent('download')
  await page.click('#isleSave')
  const path = info.outputPath('island.html')
  await (await dl).saveAs(path)
  await page.click('#returnWorld')
  await expect(page.locator('#seed')).toHaveValue('123')
  await page.click('#back')
  await page.click('#save')
  const raw = await page.evaluate(() =>
    localStorage.getItem('stark.foundry.scene.v1'),
  )
  expect(JSON.parse(raw!).world.strokes.length).toBe(1)
  await context.setOffline(true)
  await page.goto(pathToFileURL(path).href)
  await page.click('#start')
  await expect(page.locator('#hud')).toContainText('/9')
  await page.keyboard.down('w')
  await expect(page.locator('#hud')).toContainText('100 PT', { timeout: 8000 })
  await page.keyboard.up('w')
  expect(errors).toEqual([])
})
test('standalone island supports touch and restarts', async ({
  browser,
}, info) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  })
  await page.goto('/isle.html')
  await page.tap('#start')
  await expect(page.locator('#hud')).toContainText('/8')
  await page.waitForTimeout(280)
  await page.screenshot({ path: info.outputPath('isle.jpg'), quality: 90 })
  await page.tap('#pause')
  await expect(page.locator('h1')).toHaveText('PAUSE')
  await page.tap('#start')
  await expect(page.locator('#modal')).toBeHidden()
  await page.close()
})

test('LUMEN ISLE can be cleared on the exported terrain at 60 Hz', async ({
  request,
}) => {
  const html = await (await request.get('/isle.html')).text()
  const { game, world } = JSON.parse(html.match(/id="project">([^<]+)</)![1])
  const land = buildIsland(world)
  try {
    expect(checkIsland(land, world.actors, game)).toBe('')
    const run = new Flight(land, world.actors, game)
    for (const [x, z] of [
      [0, -1.5],
      [-1.5, -1.5],
      [1.5, -1.5],
      [1.5, -6],
      [6, -6],
      [6, 6],
      [-6, 6],
      [-6, -6],
    ]) {
      for (let i = 0; i < 180 && run.state.result === 'playing'; i++) {
        const dx = x - run.player.x,
          dz = z - run.player.z
        if (Math.hypot(dx, dz) < 0.05) break
        run.advance(1 / 60, (dx * 60) / 5.8, (dz * 60) / 5.8)
      }
    }
    expect(run.state.crystals.size).toBe(0)
    expect(run.state.score).toBe(800)
    expect(run.state.result).toBe('win')
  } finally {
    dispose(land.group)
  }
})
