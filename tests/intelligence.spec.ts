import { test, expect } from '@playwright/test'
import { readPlaces, village, villageActors } from '../src/game/adventure'
import { Flight, layout } from '../src/game/genesis'
import { demo } from '../src/game/rules'
import { checkpoint, resume } from '../src/game/checkpoint'
const flat = { height: () => 0, barriers: [] }
test('quest hints follow imported roles, movement and inventory', () => {
  const places = readPlaces(JSON.parse(JSON.stringify(village)))
  const f = new Flight(flat, villageActors, demo, places, 21)
  const a = f.adventure
  expect(a.objective).toContain('ミナの依頼を受ける')
  a.talk()
  expect(a.objective).toContain('↑ 星の実を拾う')
  a.update(0, 0, -3)
  expect(a.objective).toContain('ミナに星の実を届ける')
  a.update(0, 0, 0)
  a.talk()
  expect(a.objective).toContain('↘ ルカの店で開店を待つ')
  a.update(0, 2, 1)
  const shop = a.near!
  a.wait(shop)
  expect(a.objective).toContain('ルカから灯火を買う')
  a.trade(shop, 'lamp')
  expect(a.objective).toContain('ミナに灯火を渡す')
})
test('merchant shift, friendship, trading and one-time village reward across saves', () => {
  const create = () => new Flight(flat, villageActors, demo, village, 21)
  let f = create()
  let a = f.adventure
  const mina = village[0],
    luka = village.find((p) => p.role === 'merchant')!
  const move = (x: number, z: number, n: number) => {
    for (let i = 0; i < n; i++) f.advance(1 / 60, x, z)
  }
  a.greet(mina)
  a.greet(mina)
  a.talk()
  move(0, -1, 31)
  move(0, 1, 31)
  a.talk()
  expect([a.friends.get(mina), a.coins, a.clocks]).toEqual([2, 25, 1])
  move(1, 0, 20)
  expect(a.near).toBe(luka)
  a.trade(luka, 'lamp')
  expect(a.lamps).toBe(0)
  a.wait(luka)
  expect(a.price(luka)).toBe(10)
  a.greet(luka)
  expect(a.price(luka)).toBe(8)
  a.trade(luka, 'sell')
  a.trade(luka, 'lamp')
  a.trade(luka, 'clock')
  const raw = checkpoint(f, 'v')
  expect(() => resume(raw, 'other', create)).toThrow()
  expect(() =>
    resume(JSON.stringify({ ...JSON.parse(raw), coins: -5 }), 'v', create),
  ).toThrow()
  f = resume(raw, 'v', create)
  a = f.adventure
  expect([a.coins, a.lamps, a.clocks, a.awake(luka), a.price(luka)]).toEqual([
    10,
    1,
    1,
    true,
    8,
  ])
  move(-1, 0, 20)
  a.talk()
  a.talk()
  expect([a.lit.size, a.lamps, f.state.score]).toEqual([1, 0, 600])
})
test('restore moving actors and jump trajectory', () => {
  const create = () => new Flight(flat, layout(demo), demo)
  const f = create()
  f.jump()
  f.advance(1 / 60, 0, -1)
  const other = resume(checkpoint(f, 'v'), 'v', create)
  for (const run of [f, other]) run.advance(1 / 60, 1, 0)
  expect(checkpoint(other, 'v')).toBe(checkpoint(f, 'v'))
})
test('phone conversation and reload from pause', async ({ page }, info) => {
  test.setTimeout(200000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/village.html')
  await page.click('#start')
  await page.click('#talk')
  const action = (name: string) => page.getByRole('button', { name })
  await action('あいさつする').click()
  await expect(page.locator('#speaker')).toContainText('♥ 1')
  await action('依頼を受ける').click()
  await expect(page.locator('#chat p')).toContainText('星の実')
  await page.screenshot({ path: info.outputPath('chat.jpg') })
  await action('会話を終える').click()
  await page.click('#pause')
  await page.click('#saveRun')
  await expect(page.locator('#loadRun')).toBeVisible()
  await page.reload()
  await page.click('#loadRun')
  await page.click('#talk')
  await expect(page.locator('#speaker')).toContainText('♥ 1')
  await expect(action('必要な数を聞く')).toBeVisible()
})
