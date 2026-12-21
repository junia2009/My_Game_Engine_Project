import player from '../generated/player.txt?raw'
import shell from './player.html?raw'
import { decodeGame, issue, type Game } from './rules'

export function gameHTML(project: Game) {
  const game = decodeGame(project)
  const error = issue(game)
  if (error) throw Error(error)
  const json = JSON.stringify(game).replaceAll('<', '\\u003c')
  return (
    shell.replace(/<\/html>\s*$/i, '') +
    '<script type="application/json" id="project">' +
    json +
    '</script><script>' +
    player.replace(/<\/script/gi, '<\\/script') +
    '</script></html>'
  )
}
