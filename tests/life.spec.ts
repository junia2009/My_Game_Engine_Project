import { test, expect } from '@playwright/test'
import { Flight } from '../src/game/genesis'
import { demo } from '../src/game/rules'

test('guided edit, preview, save and reopen help at phone width', async ({
  page,
}, info) => {
  test.setTimeout(180000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.locator('#tryCreate')).toBeEnabled()
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390)
  await page.screenshot({ path: info.outputPath('first.jpg') })
  await page.click('#tryCreate')
  await page.click('#practice')
  await expect(page.locator('#coach')).toContainText('1/4')
  await page.screenshot({ path: info.outputPath('lesson.jpg') })
  await page.click('#board .nextAction')
  await expect(page.locator('#coach')).toContainText('2/4')
  await expect(page.locator('#coach')).toContainText('◀')
  await page.click('#preview')
  const f = page.frameLocator('#tester iframe')
  await f.locator('#go').click()
  await expect(f.locator('#cover')).toBeHidden()
  await f.locator('[data-step="-1"]').click()
  await expect(f.locator('#score')).toContainText('00100')
  await page.click('#finishTest')
  await expect(page.locator('#coach')).toContainText('3/4')
  await page.click('#done')
  await expect(page.locator('#coach')).toContainText('4/4')
  expect(
    await page.evaluate(() => localStorage.getItem('stark.foundry.scene.v1')),
  ).toBeNull()
  await page.click('#save')
  await expect(page.locator('#notice')).toContainText('保存完了')
  const data = await page.evaluate(() =>
    localStorage.getItem('stark.foundry.scene.v1'),
  )
  expect(JSON.parse(data!).game.map.split('C').length - 1).toBe(9)
  await page.reload()
  await expect(page.locator('#welcome')).toBeHidden()
  await page.click('#help')
  await expect(page.locator('#manual')).toContainText('GENESIS')
  await page.click('#learn')
  await page.click('#coach button')
  await expect(page.locator('#coach')).toHaveCount(0)
  await page.click('#done')
  expect(
    await page.evaluate(() => localStorage.getItem('stark.foundry.scene.v1')),
  ).toBe(data)
})

test('jump evades contact, no double jump, patrol and pursuit', () => {
  const create = () =>
    new Flight(
      { height: () => 0, barriers: [] },
      [
        { kind: 'P', x: 0, z: 0 },
        { kind: 'C', x: 5, z: 0 },
        { kind: 'E', x: 1.55, z: 0 },
        { kind: 'E', x: -20, z: 0 },
      ],
      demo,
    )
  const f = create(),
    standing = create()
  f.jump()
  for (let i = 0; i < 29; i++) {
    f.advance(1 / 60, 0, 0)
    standing.advance(1 / 60, 0, 0)
    if (i === 22) f.jump()
  }
  expect(f.chasing).toEqual([true, false])
  expect(f.bots[1].x).not.toBe(-20)
  expect(f.altitude).toBeGreaterThan(0.88)
  expect(f.state.hp).toBe(3)
  expect(standing.state.hp).toBe(2)
  expect(standing.bots[0].x).toBeGreaterThan(0.82)
  for (let i = 0; i < 23; i++) f.advance(1 / 60, 0, 0)
  expect(f.altitude).toBe(0)
  expect(f.state.hp).toBe(2)
})
test('3D controls and pause', async ({ page }, info) => {
  await page.goto('/isle.html')
  await page.click('#start')
  await page.click('#view')
  await expect(page.locator('#view')).toHaveText('俯瞰へ')
  await page.keyboard.press('Space')
  await page.screenshot({ path: info.outputPath('robot.jpg') })
  await page.click('#pause')
  await expect(page.locator('h1')).toHaveText('PAUSE')
})
