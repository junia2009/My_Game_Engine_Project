import { test, expect } from '@playwright/test'
import { encodeScene, parseScene } from '../src/scene'
import { transform, History, unlink } from '../src/editor'
import type { Item } from '../src/simulation'

const box: Item = {
  kind: 'box',
  x: 0,
  y: 2,
  z: 0,
  bounce: 0.5,
  yaw: 0,
  color: '#e3aaff',
  radius: 0.5,
}
const group: Item[] = [
  box,
  { ...box, x: 1, parent: 0, finish: 'glass' },
  { ...box, x: 2, parent: 1 },
]

test('v1/v2 compatibility, cycles, materials and invalid links', () => {
  expect(
    parseScene(
      JSON.stringify({ format: 'stark', version: 1, gravity: 0, items: [box] }),
    ).items,
  ).toEqual([box])
  expect(parseScene(encodeScene(group, 10)).items).toEqual(group)
  for (const bad of [
    { parent: 0 },
    { parent: 2 },
    { parent: 3 },
    { finish: 'bad' },
  ]) {
    expect(() =>
      parseScene(
        encodeScene([{ ...box, ...bad } as Item, ...group.slice(1)], 0),
      ),
    ).toThrow()
  }
})
test('transform descendants once and reject out-of-bounds edits atomically', () => {
  const items = structuredClone(group)
  expect(transform(items, group, 0, { yaw: 90, radius: 1 })).toBe(true)
  expect(items[2]).toMatchObject({ x: 0, z: -4, yaw: 90, radius: 1 })
  const before = structuredClone(items)
  expect(transform(items, group, 0, { x: 6 })).toBe(false)
  expect(items).toEqual(before)
  unlink(items, 0)
  items.shift()
  expect(items[0].parent).toBeUndefined()
  expect(items[1].parent).toBe(0)
})
test('history cap, redo and branch', () => {
  const h = new History()
  for (let i = 0; i < 101; i++)
    h.record({ items: [{ ...box, yaw: i }], gravity: 1, index: 0 })
  for (let i = 0; i < 80; i++) h.move(-1)
  expect(h.canUndo).toBe(false)
  expect(h.move(1)?.items[0].yaw).toBe(21)
  h.record({ items: group, gravity: 1, index: 0 })
  expect(h.canRedo).toBe(false)
})
test('parent selection, child movement, finish, delete, restore', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  const id = (s: string) => page.locator('#' + s)
  await id('parent').selectOption('0')
  await id('finish').selectOption('light')
  await page.locator('#tree button').first().click()
  await expect(page.locator('#parent option[value="2"]')).toHaveCount(0)
  await id('x').fill('-1')
  await page.locator('#tree button').nth(1).click()
  await expect(id('x')).toHaveValue('1')
  await id('undo').click()
  await id('redo').click()
  await id('remove').click()
  await id('undo').click()
  await page.locator('#tree button').nth(1).click()
  await expect(id('finish')).toHaveValue('light')
  await expect(id('parent')).toHaveValue('0')
  await id('play').click()
  await expect(id('undo')).toBeDisabled()
  await expect(id('finish')).toBeDisabled()
})

// The gizmo coordinates below are calibrated for the full editing viewport.
test('move the sphere with the actual Y handle and undo a gesture', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await page.click('#skipGuide')
  await expect(page.locator('#welcome')).toBeHidden()
  await page.waitForSelector('#y')
  await page.click('[data-tool=translate]')
  await page.evaluate(
    () =>
      new Promise<void>((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => r())),
      ),
  )
  await page.mouse.move(638, 255)
  await page.mouse.down()
  await page.mouse.move(638, 204, { steps: 6 })
  await page.mouse.up()
  expect(Number(await page.inputValue('#y'))).toBeGreaterThan(4)
  await page.click('#undo')
  await expect(page.locator('#y')).toHaveValue('4')
  await page.click('#redo')
  expect(Number(await page.inputValue('#y'))).toBeGreaterThan(4)
})

for (const [mode, field, x, y, dx, dy] of [
  ['rotate', 'yaw', 638, 353, 45, -4],
  ['scale', 'radius', 638, 253, 0, -40],
] as const) {
  test('drag ' + mode + ' handle', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/')
    await page.click('#skipGuide')
    await expect(page.locator('#welcome')).toBeHidden()
    const input = page.locator('#' + field)
    const before = await input.inputValue()
    await page.click('[data-tool=' + mode + ']')
    await page.evaluate(
      () =>
        new Promise<void>((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r())),
        ),
    )
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + dy, { steps: 6 })
    await page.mouse.up()
    await expect(input).not.toHaveValue(before)
    await page.keyboard.press('Control+z')
    await expect(input).toHaveValue(before)
  })
}
