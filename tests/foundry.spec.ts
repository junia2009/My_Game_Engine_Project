import { test, expect } from '@playwright/test'
for (const [width, height] of [
  [1100, 720],
  [390, 844],
]) {
  test('experiment ' + width, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const id = (name: string) => page.locator('#' + name)
    await expect(id('clock')).toContainText('Y 4.00')
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width)
    await id('gravity').fill('0')
    for (let i = 0; i < 3; i++) await id('step').click()
    await expect(id('clock')).toHaveText('0.05 s　Y 4.00')
    await id('gravity').fill('9.81')
    await id('play').click()
    await expect(id('remove')).toBeDisabled()
    await expect(id('clock')).toHaveText(/Y [012]\./, { timeout: 12000 })
    await id('play').click()
    await expect(id('mode')).toHaveText('PAUSED')
    console.log(await id('stats').textContent())
    await id('reset').click()
    await expect(id('clock')).toContainText('Y 4.00')
    await page.locator('[data-kind=box]').click()
    await expect(id('count')).toHaveText('4 / 100')
    await id('y').fill('8')
    await expect(id('clock')).toContainText('Y 8.00')
    await id('remove').click()
    await expect(id('count')).toHaveText('3 / 100')
    expect(errors).toEqual([])
  })
}
