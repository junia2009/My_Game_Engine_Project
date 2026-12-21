import { test, expect } from '@playwright/test'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import { extname } from 'node:path'
import type { AddressInfo } from 'node:net'

test('Pages subpath installs, cold starts offline, loads lazy editor and examples', async ({
  page,
  context,
}) => {
  test.setTimeout(180000)
  const prefix = '/My_Game_Engine_Project/'
  const types: Record<string, string> = {
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.html': 'text/html',
    '.png': 'image/png',
    '.webmanifest': 'application/manifest+json',
  }
  const server = createServer(async (req, res) => {
    const path = new URL(req.url!, 'http://localhost').pathname
    const file = path.slice(prefix.length) || 'index.html'
    if (!path.startsWith(prefix) || !/^(assets\/)?[\w-]+\.\w+$/.test(file))
      return res.writeHead(404).end()
    try {
      const data = await readFile('dist/' + file)
      res
        .writeHead(200, {
          'Content-Type': types[extname(file)],
          'Cache-Control': 'no-store',
        })
        .end(data)
    } catch {
      res.writeHead(404).end()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const root =
    'http://127.0.0.1:' + (server.address() as AddressInfo).port + prefix
  try {
    await page.goto(root)
    await page.click('#help')
    await page.click('#appInstall summary')
    await expect(page.locator('#appStatus')).toContainText('オフライン準備完了')
    expect(
      await page.evaluate(async () => {
        const manifest = await (
          await fetch(
            document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href,
          )
        ).json()
        return [
          new URL(manifest.start_url, location.href).href,
          manifest.display,
          (await navigator.serviceWorker.ready).scope,
        ]
      }),
    ).toEqual([root, 'standalone', root])
    await page.close()
    await context.setOffline(true)
    const app = await context.newPage()
    expect((await app.goto(root + '?home=1'))?.fromServiceWorker()).toBe(true)
    await app.click('#makeGame')
    await app.click('[value=apply]')
    await app.click('#preview')
    await app.frameLocator('#tester iframe').locator('#go').click()
    await app.click('#finishTest')
    await app.click('#done')
    await app.click('#world')
    await expect(app.locator('#gen')).toBeVisible()
    for (const file of ['lumen.html', 'isle.html', 'village.html']) {
      const response = await app.goto(root + file)
      expect(response?.fromServiceWorker()).toBe(true)
      await expect(
        app.locator(file === 'lumen.html' ? '#go' : '#start'),
      ).toBeEnabled()
    }
  } finally {
    server.close()
    server.closeAllConnections()
  }
})
