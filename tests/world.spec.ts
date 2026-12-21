import { test, expect } from '@playwright/test'
import { buildIsland, landscape, defaults, dispose } from '../src/island'
import { encodeScene, parseScene } from '../src/scene'

test('reproducible terrain, level studio pad, and ground sampling', () => {
  const a = landscape(defaults),
    b = landscape({ ...defaults, hour: 1 }),
    c = landscape({ ...defaults, seed: 99 })
  expect(a.height(18, -9)).toBe(b.height(18, -9))
  expect(a.height(18, -9)).not.toBe(c.height(18, -9))
  const island = buildIsland(defaults)
  expect(island.trees).toBeGreaterThan(0)
  expect(island.rocks).toBeGreaterThan(0)
  expect(island.height(6, 6)).toBe(0)
  expect(island.height(20, -10)).toBeCloseTo(a.height(20, -10), 5)
  expect(island.height(50, 0)).toBeLessThan(-2)
  dispose(island.group)
})
test('world settings and legacy scene validation', () => {
  expect(parseScene(encodeScene([], 1, defaults)).world).toEqual(defaults)
  expect(parseScene(encodeScene([], 1)).world).toBeUndefined()
  for (const bad of [{ seed: -1 }, { hour: 24 }, { relief: 19 }])
    expect(() =>
      parseScene(encodeScene([], 1, { ...defaults, ...bad })),
    ).toThrow()
})
function triangle(external = false) {
  const json = JSON.stringify({
    asset: { version: '2.0' },
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    buffers: [
      {
        byteLength: 36,
        ...(external ? { uri: 'https://external.invalid/check.bin' } : {}),
      },
    ],
    bufferViews: [{ buffer: 0, byteLength: 36 }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [0, 0, 0],
        max: [1, 1, 0],
      },
    ],
  })
  const n = Math.ceil(json.length / 4) * 4
  const bytes = Buffer.alloc(28 + n + 36)
  ;[0x46546c67, 2, bytes.length, n, 0x4e4f534a].forEach((v, i) =>
    bytes.writeUInt32LE(v, i * 4),
  )
  bytes.write(json.padEnd(n), 20)
  bytes.writeUInt32LE(36, 20 + n)
  bytes.writeUInt32LE(0x004e4942, 24 + n)
  bytes.writeFloatLE(1, 28 + n + 12)
  bytes.writeFloatLE(1, 28 + n + 28)
  return { name: 'test.glb', buffer: bytes, mimeType: 'model/gltf-binary' }
}
test('open island, walk, change daylight, restore settings and exit to physics', async ({
  page,
}) => {
  test.setTimeout(200000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('dialog', (d) => d.accept())
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const id = (s: string) => page.locator('#' + s)
  await id('world').click()
  await expect(id('survey')).toContainText('樹木')
  await id('lite').click()
  await expect(id('lite')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#options summary').click()
  await id('drop').click()
  await expect(id('perf')).toContainText('FPS')
  await id('seed').fill('131')
  await id('seed').press('Tab')
  await id('relief').fill('14')
  await id('hour').fill('0')
  await expect(id('solar')).toHaveText('00:00')
  await id('cycle').click()
  await expect(id('solar')).not.toHaveText('00:00')
  await id('cycle').click()
  await id('walk').click()
  await expect(id('survey')).toContainText('7.0')
  await page.keyboard.down('w')
  await expect(id('survey')).not.toContainText('7.0')
  await page.keyboard.up('w')
  await page.keyboard.press('Escape')
  await id('save').click()
  await page.reload()
  await expect(id('mode')).toHaveText('EDIT')
  await id('load').click()
  await id('world').click()
  await expect(id('seed')).toHaveValue('131')
  await expect(id('relief')).toHaveValue('14')
  await id('back').click()
  await id('play').click()
  await expect(id('world')).toBeDisabled()
  expect(errors).toEqual([])
})
test('local GLB preview rejects external URI without fetching it', async ({
  page,
}) => {
  test.setTimeout(150000)
  await page.setViewportSize({ width: 850, height: 560 })
  let remote = false
  page.on('request', (r) => {
    if (r.url().includes('external.invalid')) remote = true
  })
  await page.goto('/')
  await page.click('#world')
  await expect(page.locator('#pick')).toBeVisible()
  await page.setInputFiles('#glb', triangle())
  await expect(page.locator('#asset')).toContainText('test.glb')
  await page.setInputFiles('#glb', triangle(true))
  await expect(page.locator('#asset')).toContainText('読み込み不可')
  expect(remote).toBe(false)
  await page.click('#discard')
  await expect(page.locator('#discard')).toBeDisabled()
})
