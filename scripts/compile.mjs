import { build } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
for (const name of ['player', 'voyage']) {
  const result = await build({
    configFile: false,
    publicDir: false,
    build: {
      write: false,
      lib: {
        entry: 'src/game/' + name + '.ts',
        name: 'StarkPlayer',
        formats: ['iife'],
      },
      minify: 'esbuild',
    },
  })
  const { code } = [result].flat()[0].output[0]
  const license = await readFile('node_modules/three/LICENSE', 'utf8')
  await mkdir('src/generated', { recursive: true })
  await writeFile(
    'src/generated/' + name + '.txt',
    '/* Three.js ' + license + ' */\n' + code,
  )
}
