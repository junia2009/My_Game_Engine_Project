import { test, expect } from '@playwright/test'
import R from '@dimforge/rapier3d-compat'
import { Simulation, type Item } from '../src/simulation'
import { parseScene, encodeScene } from '../src/scene'

const ball: Item = {
  kind: 'ball',
  x: 0,
  y: 8,
  z: 0,
  bounce: 0.9,
  yaw: 0,
  color: '#ffaa00',
  radius: 0.8,
}

test('retained history, contact replay and branching', async () => {
  await R.init()
  const sim = new Simulation([ball])
  const values = [8]
  for (let i = 0; i < 687; i++) {
    sim.step(i < 100 ? 9.81 : 5)
    values.push(sim.body(ball).translation().y)
  }
  expect(sim.start).toBe(87)
  expect(() => sim.seek(86)).toThrow()
  for (const tick of [87, 91, 105, 178, 687, 88]) {
    expect(sim.seek(tick)).toBe(tick <= 100 ? 9.81 : 5)
    expect(sim.body(ball).translation().y).toBeCloseTo(values[tick], 5)
  }
  sim.step(0)
  expect(sim.end).toBe(89)
  expect(sim.start).toBe(87)
  expect(() => sim.seek(90)).toThrow()
  sim.seek(87)
  sim.dispose()
})

test('scene schema and bounds', () => {
  const raw = encodeScene([ball], 9.81)
  expect(parseScene(raw)).toEqual({ items: [ball], gravity: 9.81 })
  for (const bad of [
    { kind: 'script' },
    { radius: 5 },
    { color: 'red' },
    { y: 0 },
    { x: '1' },
    { bounce: 1.2 },
  ])
    expect(() =>
      parseScene(encodeScene([{ ...ball, ...bad } as Item], 9.81)),
    ).toThrow()
  expect(() => parseScene(encodeScene(Array(101).fill(ball), 9.81))).toThrow()
  expect(() => parseScene(encodeScene([], 26))).toThrow()
})

test('file and local persistence without losing edits on invalid input', async ({
  page,
}) => {
  page.on('dialog', (d) => d.accept())
  await page.goto('/')
  const id = (name: string) => page.locator('#' + name)
  await id('y').fill('7')
  await id('gravity').fill('1.62')
  await id('save').click()
  const download = page.waitForEvent('download')
  await id('export').click()
  const path = await (await download).path()
  await page.reload()
  await expect(id('clock')).toContainText('Y 4.00')
  await id('load').click()
  await expect(id('y')).toHaveValue('7')
  await expect(id('gravity')).toHaveValue('1.62')
  await id('remove').click()
  await id('file').setInputFiles({
    name: 'bad.stark',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  })
  await expect(id('notice')).toContainText('無効')
  await expect(id('count')).toHaveText('2 / 100')
  await id('file').setInputFiles(path)
  await expect(id('y')).toHaveValue('7')
  await expect(id('count')).toHaveText('3 / 100')
})

test('scrub during playback, change gravity and resume', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const id = (name: string) => page.locator('#' + name)
  await id('play').click()
  await expect(id('save')).toBeDisabled()
  await expect
    .poll(async () => Number(await id('timeline').getAttribute('max')))
    .toBeGreaterThan(40)
  await id('timeline').fill('0')
  await expect(id('mode')).toHaveText('PAUSED')
  await expect(id('clock')).toContainText('Y 4.00')
  await id('gravity').fill('0')
  await id('step').click()
  await expect(id('timeline')).toHaveAttribute('max', '1')
  await expect(id('clock')).toContainText('Y 4.00')
  await id('reset').click()
  await expect(id('timeline')).toBeDisabled()
})
