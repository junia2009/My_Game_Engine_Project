import shell from './voyage.html?raw'
import player from '../generated/voyage.txt?raw'
import type { IslandConfig } from '../island'
import { decodeGame, type Game } from './rules'
import { layout } from './genesis'

export function islandHTML(game: Game, world: IslandConfig) {
  const config = JSON.stringify({
    game: decodeGame(game),
    world: { ...world, actors: world.actors ?? layout(game) },
  }).replaceAll('<', '\\u003c')
  return (
    shell.replace(/<\/body>\s*<\/html>\s*$/i, '') +
    '<script type="application/json" id="project">' +
    config +
    '</script><script>' +
    player.replace(/<\/script/gi, '<\\/script') +
    '</script></body></html>'
  )
}
