import { test, expect } from '@playwright/test'
import { projectScene } from '../src/game/fromScene'
import { demo, Match } from '../src/game/rules'

test('projection scales, rejects overlaps and keeps the starting game winnable', () => {
  const ball = { kind: 'ball' as const, x: 0, z: 0 }
  expect(() => projectScene([ball, ball], demo)).toThrow('重なり')
  expect(() => projectScene([], demo)).toThrow('球')
  expect(projectScene([{ ...ball, x: 50 }], demo)[44]).toBe('C')
  const map = projectScene(
    [ball, { kind: 'box', x: -2, z: 0 }, { kind: 'drum', x: 2, z: 0 }],
    demo,
  )
  const match = new Match({ ...demo, map })
  for (let i = 0; i < 3; i++) match.move(-9)
  expect(match.result).toBe('win')
})

test('phone EDIT → confirm → CREATE → play and undo', async ({
  page,
}, info) => {
  test.setTimeout(180000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.locator('#makeGame')).toBeEnabled()
  await page.screenshot({ path: info.outputPath('edit.jpg') })
  await page.click('#makeGame')
  await page.click('#fromScene [value=back]')
  await page.click('#makeGame')
  await expect(page.locator('[data-piece=C]')).toHaveCount(1)
  await page.screenshot({ path: info.outputPath('map.jpg') })
  await page.click('#fromScene [value=apply]')
  await expect(page.locator('#board [data-tile=C]')).toHaveCount(1)
  await expect(page.locator('#board [data-tile=E]')).toHaveCount(1)
  await page.click('#preview')
  const game = page.frameLocator('#tester iframe')
  await game.locator('#go').click()
  await expect(game.locator('#cover')).toBeHidden()
  await page.click('#finishTest')
  await page.click('#done')
  await page.click('#undo')
  await page.click('#creatorBtn')
  await expect(page.locator('#board [data-tile=C]')).toHaveCount(8)
})
