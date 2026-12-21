import { test, expect } from '@playwright/test'
import R from '@dimforge/rapier3d-compat'
import { Evolve, Trail } from '../src/evolve'
import { buildIsland, defaults, dispose } from '../src/island'
import { Probe } from '../src/probe'

test('adaptive windows resist spikes and recover with hysteresis', () => {
  const q = new Evolve()
  const run = (n: number, ms: number, auto = true) => {
    for (let i = 0; i < n; i++) q.sample(ms, auto)
  }
  run(20, 50)
  expect(q.level).toBe(0)
  run(20, 50)
  expect(q.level).toBe(1)
  run(120, 50)
  expect(q.level).toBe(2)
  run(600, 10, false)
  expect(q.level).toBe(2)
  q.reset()
  run(700, 10)
  expect(q.level).toBe(1)
  q.sample(2000, true)
  expect(q.level).toBe(1)
})
test('walk bounds, obstacles, clearance and slopes', () => {
  const t = new Trail((x, z) => (x > 2 ? 3 : z < -1 ? -5 : 0), -1.53, [
    { kind: 'tree', x: 0, z: 2, r: 0.2, bottom: 0, top: 4 },
    { kind: 'rock', x: -1, z: 0, r: 0.35, bottom: 0, top: 0.5 },
    { kind: 'object', x: 1, z: 0, r: 0.5, bottom: 3, top: 4 },
  ])
  expect(t.move(0, 0, 0, 5).z).toBeLessThan(1.6)
  expect(t.move(0, 0, -3, 0).x).toBeGreaterThan(-0.4)
  expect(t.move(0, 0, 3, 0).x).toBeCloseTo(2, 0)
  expect(t.move(0, 0, 0, -3).z).toBeGreaterThan(-1.1)
})
test('LOD reduces triangle count and probe collides with terrain', async () => {
  await R.init()
  const island = buildIsland(defaults)
  const count = () =>
    island.group.children.reduce(
      (sum, o: any) =>
        sum +
        (o.visible
          ? ((o.geometry.index?.count ?? o.geometry.attributes.position.count) *
              (o.count ?? 1)) /
            3
          : 0),
      0,
    )
  island.lod(10, 0, false)
  const near = count()
  island.lod(80, 1, false)
  expect(count()).toBeLessThan(near * 0.3)
  const probe = new Probe(island, 0, 0)
  const path = Array.from({ length: 120 }, () => probe.advance(1 / 60).y)
  expect(Math.min(...path)).toBeGreaterThan(0.5)
  expect(Math.min(...path)).toBeLessThan(0.8)
  const impact = path.findIndex((y) => y < 0.8)
  expect(impact).toBeGreaterThan(50)
  expect(Math.max(...path.slice(impact + 1))).toBeGreaterThan(1.05)
  probe.drop(island.height(-13, -14) + 6, -13, -14)
  let minClearance = Infinity
  for (let i = 0; i < 150; i++) {
    const p = probe.advance(1 / 60)
    minClearance = Math.min(minClearance, p.y - island.height(p.x, p.z))
  }
  expect(minClearance).toBeGreaterThan(0.4)
  expect(minClearance).toBeLessThan(1.5)
  probe.dispose()
  dispose(island.group)
})

test('WORLD frame sampling and near view shader check', async ({
  page,
}, info) => {
  test.setTimeout(210000)
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  await page.setViewportSize({ width: 1200, height: 720 })
  await page.goto('/')
  await page.click('#world')
  await page.click('#lite')
  await page.click('#lite')
  await page.fill('#hour', '17.45')
  for (const label of ['高', '軽量']) {
    await expect(page.locator('#lite')).toHaveText(label)
    await page.waitForTimeout(900)
    const fps = await page.evaluate(async () => {
      const start = performance.now()
      for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame)
      return 12000 / (performance.now() - start)
    })
    console.log(label, fps.toFixed(1), 'FPS')
    if (label === '高') {
      await page.screenshot({
        path: info.outputPath('overview.jpg'),
        quality: 87,
      })
      await page.click('#walk')
      await expect(page.locator('#perf')).toContainText('近景', {
        timeout: process.env.STARK_SOFTWARE_GL === '1' ? 75000 : 10000,
      })
      await page.screenshot({ path: info.outputPath('walk.jpg'), quality: 87 })
      await page.click('#walk')
      await page.click('#lite')
      await page.click('#lite')
    }
  }
  expect(problems).toEqual([])
})
