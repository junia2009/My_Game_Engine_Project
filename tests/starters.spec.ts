import { test, expect } from '@playwright/test'
import { generate, starters } from '../src/game/starters'
import { issue, Match, decodeGame } from '../src/game/rules'
import { layout, checkIsland } from '../src/game/genesis'
import { buildIsland, dispose } from '../src/island'
import { encodeScene, parseScene } from '../src/scene'

test('every genre and rotation has a winning path, reachable island and valid save', () => {
  test.setTimeout(90000)
  const loop = 'LLUU' + 'RRRR' + 'DDDD'
  const paths = [
    loop + 'LLLL',
    loop + 'LLLL',
    'LLLLUUUURRRRRRRRDDDDDDDDLLLLLLLL',
    'LLUURRRRDRDDLDDLLLLU',
  ]
  starters.forEach((_, i) => {
    for (let t = 0; t < 4; t++) {
      const { game, world } = generate(i, t)
      expect(issue(decodeGame(game))).toBe('')
      expect(parseScene(encodeScene([], 2, world, game)).game).toEqual(game)
      const m = new Match(game)
      for (const d of paths[i]) {
        m.tick(125)
        m.move([-9, 1, 9, -1][('URDL'.indexOf(d) + t) % 4])
      }
      expect(m.result, game.title + ' ' + t).toBe('win')
      if (i === 1) expect(m.level).toBe(7)
      if (i === 2) expect(m.time).toBeGreaterThan(game.seconds * 1000)
      const land = buildIsland(world)
      try {
        expect(
          checkIsland(land, layout(game), game),
          game.title + ' ' + t,
        ).toBe('')
      } finally {
        dispose(land.group)
      }
    }
  })
})

test('puzzle allows the last pickup on step 20 and rejects unfinished runs', () => {
  const m = new Match(generate(3, 0).game)
  m.move(-9)
  expect(m.steps).toBe(0)
  for (let n = 0; n < 20; n++) m.move(n % 2 ? 1 : -1)
  expect(m.result).toBe('lose')
  const win = new Match(generate(3, 0).game)
  for (const c of 'LLUURRRRDRDDLDDLLLLU')
    win.move([-9, 1, 9, -1]['URDL'.indexOf(c)])
  expect(win.steps).toBe(20)
  expect(win.result).toBe('win')
})

test('phone genre preview, cancel, apply and undo without overwriting storage', async ({
  page,
}, info) => {
  test.setTimeout(220000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.locator('#tryCreate')).toBeEnabled()
  await page.click('#save')
  const saved = () =>
    page.evaluate(() => localStorage.getItem('stark.foundry.scene.v1'))
  const original = await saved()
  expect(original).toBeTruthy()
  await page.click('#tryCreate')
  await page.getByRole('button', { name: 'パズル', exact: true }).click()
  await page.click('#variation')
  await expect(page.locator('#conceptStory')).toContainText('上の結晶')
  await page.getByRole('button', { name: 'RPG', exact: true }).click()
  await expect(page.locator('#blueprint i')).toHaveCount(81)
  expect(
    await page
      .locator('#genres')
      .evaluate((n) => n.scrollWidth <= n.clientWidth),
  ).toBe(true)
  await page.screenshot({ path: info.outputPath('choose.jpg') })
  await page.click('#sample')
  const frame = page.frameLocator('#audition iframe')
  await frame.locator('#go').click()
  await frame.locator('[data-step="-1"]').click()
  await frame.locator('[data-step="-1"]').click()
  await expect(frame.locator('#state')).toContainText('Lv.2')
  await page.click('#leaveSample')
  page.once('dialog', (d) => d.dismiss())
  await page.click('#useGenre')
  await expect(page.locator('#genres')).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.click('#useGenre')
  await expect(page.locator('#nameGame')).toHaveValue('星守りの旅')
  await page.click('#done')
  await page.click('#undo')
  await page.click('#creatorBtn')
  await expect(page.locator('#nameGame')).toHaveValue('LUMEN RUN')
  expect(await saved()).toBe(original)
})
