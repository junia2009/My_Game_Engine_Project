import { build } from 'vite'
import { writeFile } from 'node:fs/promises'
await build({
  configFile: false,
  publicDir: false,
  build: {
    outDir: 'src/generated',
    emptyOutDir: false,
    lib: {
      entry: 'src/game/example.ts',
      formats: ['es'],
      fileName: () => 'example.mjs',
    },
  },
})
const { default: html } = await import('../src/generated/example.mjs')
await writeFile('dist/lumen.html', html)
