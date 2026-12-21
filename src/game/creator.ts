import type { Guide } from '../guide'
import {
  actions,
  checks,
  events,
  demo,
  issue,
  tiles,
  type Game,
  type Rule,
} from './rules'
import { gameHTML } from './export'
import './creator.css'

export function createEditor(game: Game, done: () => void, coach: Guide) {
  const dialog = document.createElement('dialog')
  dialog.id = 'creator'
  dialog.innerHTML = `
 <div class="cbar"><button id="done">‹ 編集へ</button><b>CREATE　/　01</b><button id="preview">▶ 試遊</button><button id="publish">HTML書出</button></div>
 <div class="workspace">
 <section><h2>01　/　ARENA</h2>
 <div class="brushes"></div>
 <div id="board"></div>
 <div class="line"><button id="revert">↶ 戻す</button><button id="resetDemo">作例に戻す</button></div>
 <p>上で種類を選び、マスをタップして配置。自機は1機、追跡機は最大8機です。</p>
 </section>
 <section><h2>02　/　MISSION</h2>
 <label>作品名<input id="nameGame" maxlength="36"/></label>
 <label>開始時の説明<textarea id="brief" maxlength="100"></textarea></label>
 <div class="numbers">
 <label>初期HP<input id="health" type="number" min="1" max="9"/></label>
 <label>制限（秒）<input id="limit" type="number" min="15" max="180"/></label>
 <label>敵の間隔（ms）<input id="speed" type="number" min="300" max="1500"/></label></div>
 <h2>03　/　LOGIC</h2>
 <p>上から順に判定。HPか残り時間が0になると終了します。ルール変更後は開始時の説明も確認してください。</p>
 <div id="graph"></div><button id="append">＋ ルールを追加</button>
 <p>「編集へ」で変更を反映。次回も編集するにはスタジオで「保存」または「書出」を選んでください。</p>
 </section></div>
 <div id="warning" role="status"></div>
 <div id="tester" hidden><button id="finishTest">‹ 試遊終了</button><iframe title="試遊" sandbox="allow-scripts"></iframe></div>`
  document.body.append(dialog)
  const get = (id: string) => dialog.querySelector<HTMLElement>('#' + id)!
  const key = (id: string) => get(id) as HTMLButtonElement
  const field = (id: string) => get(id) as HTMLInputElement
  const frame = dialog.querySelector('iframe')!
  const history: Game[] = []
  let brush = 'C'
  const glyph: Record<string, string> = {
    P: '▲',
    C: '◆',
    E: '⦿',
    '#': '▤',
    '.': '·',
  }
  const buttons = new Map<string, HTMLButtonElement>()
  function report() {
    const msg = !game.title.trim() ? '作品名を入力してください' : issue(game)
    get('warning').textContent = msg
    get('warning').hidden = !msg
    key('publish').disabled = key('preview').disabled = !!msg
    key('revert').disabled = !history.length
    key('append').disabled = game.rules.length >= 12
  }
  function record() {
    history.push(structuredClone(game))
    if (history.length > 80) history.shift()
  }
  for (const [k, v] of Object.entries(tiles)) {
    const b = document.createElement('button')
    b.dataset.brush = k
    b.textContent = glyph[k] + ' ' + v
    b.onclick = () => {
      brush = k
      for (const [id, btn] of buttons)
        btn.setAttribute('aria-pressed', String(id === k))
    }
    buttons.set(k, b)
    dialog.querySelector('.brushes')!.append(b)
  }
  buttons.get(brush)!.click()
  function board() {
    get('board').replaceChildren()
    ;[...game.map].forEach((cell, i) => {
      const b = document.createElement('button')
      b.dataset.tile = cell
      b.textContent = glyph[cell]
      b.setAttribute(
        'aria-label',
        Math.floor(i / 9) +
          1 +
          '行' +
          ((i % 9) + 1) +
          '列 ' +
          tiles[cell as keyof typeof tiles],
      )
      b.onclick = () => {
        if (cell === brush) return
        if (cell === 'P') {
          get('warning').hidden = false
          get('warning').textContent =
            '自機を移すには「自機」で別のマスを選択してください'
          return
        }
        if (brush === 'E' && game.map.split('E').length > 8) {
          get('warning').hidden = false
          get('warning').textContent = '追跡機は8機までです'
          return
        }
        record()
        const a = [...game.map]
        if (brush === 'P') a[a.indexOf('P')] = '.'
        a[i] = brush
        game.map = a.join('')
        board()
        report()
        if (brush === 'C' && !key('preview').disabled) coach.placed(i, game.map)
      }
      get('board').append(b)
    })
  }
  function graph() {
    get('graph').replaceChildren()
    game.rules.forEach((rule, i) => {
      const line = document.createElement('div')
      line.className = 'rule'
      const tools = document.createElement('div')
      tools.className = 'line'
      tools.textContent = 'RULE ' + String(i + 1).padStart(2, '0')
      for (const [text, delta] of [
        ['↑', -1],
        ['↓', 1],
        ['削除', 0],
      ] as const) {
        const b = document.createElement('button')
        b.textContent = text
        b.disabled = !game.rules[i + delta]
        b.onclick = () => {
          record()
          const [removed] = game.rules.splice(i, 1)
          if (delta) game.rules.splice(i + delta, 0, removed)
          graph()
          report()
        }
        tools.append(b)
      }
      line.append(tools)
      function node<K extends keyof Rule>(
        name: K,
        title: string,
        options: Record<string, string>,
      ) {
        const label = document.createElement('label')
        label.textContent = title
        label.className = name
        const s = document.createElement('select')
        s.dataset.node = name
        for (const [id, text] of Object.entries(options))
          s.add(new Option(text, id))
        s.value = rule[name]
        s.onchange = () => {
          record()
          rule[name] = s.value as Rule[K]
          report()
          graph()
        }
        label.append(s)
        return label
      }
      line.append(
        node('on', '発生', events),
        node('when', '条件', checks),
        node('yes', '成立', actions),
      )
      if (rule.when !== 'always') line.append(node('no', '不成立', actions))
      get('graph').append(line)
    })
  }
  function render() {
    for (const [id, k] of [
      ['nameGame', 'title'],
      ['brief', 'brief'],
      ['health', 'hp'],
      ['limit', 'seconds'],
      ['speed', 'speed'],
    ] as const) {
      const f = field(id)
      f.value = String(game[k])
      f.onchange = () => {
        record()
        if (k === 'title' || k === 'brief') {
          game[k] = f.value.trim() || (k === 'title' ? 'MY GAME' : '')
        } else
          game[k] = Math.max(+f.min, Math.min(+f.max, Math.round(+f.value)))
        f.value = String(game[k])
        report()
      }
    }
    board()
    graph()
    report()
  }
  key('append').onclick = () => {
    record()
    game.rules.push({
      on: 'crystal',
      when: 'always',
      yes: 'points',
      no: 'none',
    })
    graph()
    report()
  }
  key('revert').onclick = () => {
    const last = history.pop()
    if (last) {
      Object.assign(game, last)
      render()
    }
  }
  key('resetDemo').onclick = () => {
    record()
    Object.assign(game, structuredClone(demo))
    render()
  }
  key('publish').onclick = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([gameHTML(game)], { type: 'text/html;charset=utf-8' }),
    )
    a.download =
      (game.title.replace(/[^\p{L}\p{N}]+/gu, '-') || 'stark') + '.html'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }
  key('preview').onclick = () => {
    get('tester').hidden = false
    frame.srcdoc = gameHTML(game)
  }
  const finish = () => {
    if (!get('tester').hidden) coach.tested()
    frame.removeAttribute('srcdoc')
    get('tester').hidden = true
  }
  key('finishTest').onclick = finish
  key('done').onclick = () => dialog.close()
  dialog.oncancel = (e) => {
    if (!get('tester').hidden) {
      e.preventDefault()
      finish()
    }
  }
  dialog.onclose = () => {
    finish()
    done()
  }
  return () => {
    history.length = 0
    render()
    dialog.showModal()
    dialog.scrollTop = 0
  }
}
