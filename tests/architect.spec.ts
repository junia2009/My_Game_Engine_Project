import { test, expect } from '@playwright/test'
import { village, villageActors, make, surface } from '../src/game/adventure'
import { checkIsland, Flight } from '../src/game/genesis'
import { demo } from '../src/game/rules'
import { defaults, buildIsland, dispose } from '../src/island'
import { encodeScene, parseScene } from '../src/scene'
import { pathToFileURL } from 'node:url'

test('architect persistence, validation, houses and traversable decks', () => {
  const world = { ...defaults, places: village, actors: villageActors }
  expect(parseScene(encodeScene([], 2, world, demo)).world).toEqual(world)
  for (const patch of [
    { kind: 'invalid' },
    { x: NaN },
    { turn: 6 },
    { count: -1 },
    { reward: 0 },
    { line: 'x'.repeat(73) },
  ]) {
    expect(() =>
      parseScene(
        encodeScene([], 2, {
          ...world,
          places: [{ ...village[0], ...patch } as (typeof village)[number]],
        }),
      ),
    ).toThrow()
  }
  const flat = { height: () => 0, barriers: [] }
  expect(checkIsland(flat, villageActors, demo, [make('npc', 2, 2)])).toContain(
    '星の実',
  )
  expect(
    checkIsland(flat, villageActors, demo, [make('house', 0, 0)]),
  ).not.toBe('')
  const water = {
    height: (x: number, z: number) => (Math.abs(z) < 2 ? -3 : 0),
    barriers: [],
  }
  const bridge = make('bridge', 0, 0)
  const f = new Flight(
    water,
    [
      { kind: 'P', x: 0, z: 3.5 },
      { kind: 'C', x: 0, z: -4 },
    ],
    demo,
    [bridge],
  )
  for (let i = 0; i < 100; i++) f.advance(1 / 60, 0, -1)
  expect(f.state.result).toBe('win')
  expect(surface(flat, [make('stairs', 0, 0)]).height(0, 0)).toBeGreaterThan(
    0.8,
  )
})
test('village accepts, triggers once, delivers once, consumes, clears and resets', () => {
  const land = buildIsland(defaults)
  try {
    expect(checkIsland(land, villageActors, demo, village)).toBe('')
    const run = new Flight(land, villageActors, demo, village),
      a = run.adventure
    a.talk()
    a.talk()
    expect(a.accepted.size).toBe(1)
    expect(a.done.size).toBe(0)
    const move = (dx: number, dz: number, frames: number) => {
      for (let i = 0; i < frames; i++) run.advance(1 / 60, dx, dz)
    }
    move(0, -1, 31)
    expect(a.fruit).toBe(1)
    move(0, 1, 31)
    expect(run.state.score).toBe(100)
    a.talk()
    a.talk()
    expect([a.fruit, a.clocks, a.done.size]).toEqual([0, 1, 1])
    const before = run.state.time
    a.use()
    a.use()
    expect(run.state.time).toBeCloseTo(before + 10000)
    move(1, 0, 62)
    move(-1, 0, 124)
    move(1, 0, 62)
    move(0, -1, 90)
    expect(run.state.result).toBe('win')
    expect(
      new Flight(land, villageActors, demo, village).adventure.done.size,
    ).toBe(0)
  } finally {
    dispose(land.group)
  }
})
test('village starts on phone, exposes mission and inventory', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/village.html')
  await page.click('#start')
  await expect(page.locator('#talk')).toContainText('ミナ')
  await page.click('#talk')
  await expect(page.locator('#story')).toContainText('星の実')
  await page.screenshot({ path: info.outputPath('village.jpg') })
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390)
})
test('edit village resident, undo an edit and export playable offline', async ({
  page,
  context,
}, info) => {
  test.setTimeout(300000)
  await page.setViewportSize({ width: 1060, height: 780 })
  await page.goto('/')
  await page.click('#world')
  await page.click('#lite')
  await page.click('#gen')
  page.once('dialog', (d) => d.accept())
  await page.click('#settle')
  await page.click('#architect')
  await page.click('[data-plan="npc"]')
  await page.mouse.click(488, 390)
  await expect(page.locator('[name=person]')).toHaveValue('ミナ')
  await page.fill('[name=person]', 'カイ')
  await page.fill('[name=line]', '<b>森の案内人</b>')
  await page.click('#savePlace')
  await page.click('[data-plan="house"]')
  await page.mouse.click(300, 330)
  await expect(page.locator('#tip')).toContainText('家を反映')
  await page.click('#backStroke')
  const download = page.waitForEvent('download')
  await page.click('#isleSave')
  const path = info.outputPath('village.html')
  await (await download).saveAs(path)
  await context.setOffline(true)
  await page.goto(pathToFileURL(path).href)
  await page.click('#start')
  await expect(page.locator('#talk')).toContainText('カイ')
  await page.click('#talk')
  await expect(page.locator('#story')).toContainText('<b>森の案内人</b>')
  await expect(page.locator('#story b')).toHaveCount(0)
})
