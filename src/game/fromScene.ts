import type { Item } from '../simulation'
import { issue, type Game } from './rules'

const tile = { ball: 'C', box: '#', drum: 'E' } as const
const glyph: Record<string, string> = {
  C: '◆',
  '#': '▤',
  E: '⦿',
  P: '▲',
  '.': '',
}

// Use world X/Z, preserving the origin and aspect ratio. Never drop stacked items.
export function projectScene(
  items: Pick<Item, 'kind' | 'x' | 'z'>[],
  game: Game,
) {
  if (items.length > 80)
    throw Error('自機用に1マス必要です。物体を80個以下にしてください。')
  if (items.filter((i) => i.kind === 'drum').length > 8)
    throw Error('追跡機は8機までです。円柱を減らしてください。')
  const unit = Math.max(
    1,
    ...items.map((i) => Math.max(Math.abs(i.x), Math.abs(i.z)) / 4),
  )
  const cells = Array<string>(81).fill('.')
  const used = new Map<number, number>()
  items.forEach(({ kind, x, z }, i) => {
    const cell = 40 + Math.round(x / unit) + 9 * Math.round(z / unit)
    if (used.has(cell))
      throw Error(
        '物体 ' +
          used.get(cell) +
          ' と ' +
          (i + 1) +
          ' が重なります。「移動」でXかZを離してください。',
      )
    cells[cell] = tile[kind]
    used.set(cell, i + 1)
  })
  if (!cells.includes('C'))
    throw Error('「＋ 球」で集める結晶を1個以上置いてください。')
  const free = cells.map((_, i) => i).filter((i) => cells[i] === '.')
  const cost = (i: number) =>
    Math.abs((i % 9) - 4) + Math.abs(Math.floor(i / 9) - 7)
  free.sort((a, b) => cost(a) - cost(b))
  for (const i of free) {
    cells[i] = 'P'
    const map = cells.join('')
    const warning = issue({ ...game, map })
    if (!warning) return map
    if (i === free.at(-1)) throw Error(warning)
    cells[i] = '.'
  }
  throw Error('全ての結晶に行けません。箱を動かして道を開けてください。')
}

export function scenePreview(
  items: Item[],
  game: Game,
  independent: boolean,
  apply: (map: string) => void,
) {
  const dialog = document.createElement('dialog')
  dialog.id = 'fromScene'
  dialog.setAttribute('aria-labelledby', 'fromTitle')
  dialog.innerHTML = `
    <small>EDIT　→　CREATE　 /　9 × 9</small>
    <h2 id="fromTitle">この配置でゲームを作る</h2>
    <div class="legend"><b>◆ 球 → 結晶</b><b>▤ 箱 → 壁</b><b>⦿ 円柱 → 追跡機</b></div>
    <div class="projection" aria-hidden="true"></div>
    <output></output>
    <p>上から見た位置だけを使います。高さ・大きさ・落下の動きは引き継ぎません。自機は自動配置されます。</p>
    <p>「<span></span>」のマップを置き換えます。元の物体とゲームのルールは残ります。${independent ? '島の独自配置は変わりません。' : '連動中の島にも反映されます。'}</p>
    <form method="dialog"><button value="back">戻る</button><button value="apply" disabled>CREATEに反映 →</button></form>`
  dialog.querySelector('span')!.textContent = game.title
  const board = dialog.querySelector('.projection')!
  const status = dialog.querySelector('output')!
  try {
    const map = projectScene(items, game)
    for (const c of map) {
      const cell = document.createElement('i')
      cell.dataset.piece = c
      cell.textContent = glyph[c]
      board.append(cell)
    }
    status.textContent = '▲ 自機から出発。次の画面で「試遊」→「スタート」'
    dialog.querySelector<HTMLButtonElement>('[value=apply]')!.disabled = false
    dialog.addEventListener('close', () => {
      if (dialog.returnValue === 'apply') apply(map)
    })
  } catch (e) {
    board.remove()
    status.textContent = (e as Error).message
  }
  dialog.onclose = () => dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
}
