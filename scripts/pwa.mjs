import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'

// Run after standalone games and lazy chunks have all been emitted.
const paths = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && entry.name !== 'sw.js')
  .map((entry) =>
    (entry.parentPath + '/' + entry.name).replaceAll('\\', '/').slice(5),
  )
  .sort()
const template = await readFile('scripts/worker.js', 'utf8')
const hash = createHash('sha256').update(template)
for (const path of paths)
  hash.update(path).update(await readFile('dist/' + path))
await writeFile(
  'dist/sw.js',
  template
    .replace('__REVISION__', hash.digest('hex'))
    .replace('__FILES__', JSON.stringify(paths)),
)
