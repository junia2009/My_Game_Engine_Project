import { generate, starters } from './starters'
import './chooser.css'

export function chooser(
  apply: (project: ReturnType<typeof generate>) => void,
  practice: () => void,
) {
  const panel = document.createElement('dialog')
  panel.id = 'genres'
  panel.setAttribute('aria-labelledby', 'question')
  panel.innerHTML = `<button id="cancelGenre" aria-label="閉じる">×</button>
 <small>STARK　/　NEW GAME</small>
 <h1 id="question">どんなゲームを作る？</h1>
 <div id="picks"></div>
 <div id="concept">
 <div id="blueprint" aria-label="マップの見本"></div>
 <div aria-live="polite"><h2 id="conceptName"></h2><p id="conceptStory"></p><b id="conceptStats"></b></div>
 </div>
 <div id="legend"><span>▲ 自機　◆ 結晶　● 敵</span><button id="variation">↻ 配置を回す</button></div>
 <div id="genreActions"><button id="sample">▶ まず遊ぶ</button><button id="useGenre">この設定で作る →</button></div>
 <p id="genreNote" role="status">試遊中は今の作品がそのまま残ります。</p>
 <button id="practice">今のマップで操作を練習する</button>
 <div id="audition" hidden><button id="leaveSample">‹ 選択に戻る</button><iframe title="ジャンルの試遊" sandbox="allow-scripts"></iframe></div>`
  document.body.append(panel)
  const el = (id: string) => panel.querySelector<HTMLButtonElement>('#' + id)!
  const frame = panel.querySelector('iframe')!
  let index = 0,
    turns = 0
  let project = generate(0, 0)
  function render() {
    project = generate(index, turns)
    const { game, color } = project
    panel.style.setProperty('--accent', color)
    panel
      .querySelectorAll('#picks button')
      .forEach((b, i) => b.setAttribute('aria-pressed', String(index === i)))
    const cells = [...game.map].map((c) => {
      const cell = document.createElement('i')
      cell.dataset.symbol = c
      return cell
    })
    el('blueprint').replaceChildren(...cells)
    el('conceptName').textContent = game.title
    el('conceptStory').textContent = game.brief
    el('conceptStats').textContent =
      game.seconds +
      '秒　HP ' +
      game.hp +
      '　結晶 ' +
      (game.map.split('C').length - 1)
    el('genreNote').textContent = '試遊中は今の作品がそのまま残ります。'
  }
  starters.forEach(({ name, color }, i) => {
    const b = document.createElement('button')
    b.textContent = name
    b.style.setProperty('--tone', color)
    b.onclick = () => {
      index = i
      turns = 0
      render()
    }
    el('picks').append(b)
  })
  el('variation').onclick = () => {
    turns = (turns + 1) % 4
    render()
  }
  const stop = () => {
    el('audition').hidden = true
    frame.removeAttribute('srcdoc')
    el('sample').focus()
  }
  el('leaveSample').onclick = stop
  panel.oncancel = (e) => {
    if (!el('audition').hidden) {
      e.preventDefault()
      stop()
    }
  }
  el('cancelGenre').onclick = () => panel.close()
  el('practice').onclick = () => {
    panel.close()
    practice()
  }
  el('sample').onclick = async () => {
    const selected = project
    el('sample').disabled = true
    try {
      const { gameHTML } = await import('./export')
      if (!panel.open || project !== selected) return
      frame.srcdoc = gameHTML(selected.game)
      el('audition').hidden = false
      el('leaveSample').focus()
    } catch {
      el('genreNote').textContent =
        '試遊を開けませんでした。通信を確認して再試行してください。'
    } finally {
      el('sample').disabled = false
    }
  }
  el('useGenre').onclick = () => {
    if (
      !confirm(
        '「' +
          project.game.title +
          '」でゲーム設定と島の地形・建物・NPC・配置を入れ替えます。保存済みデータは変わりません。「編集へ」の後、↶で元に戻せます。続けますか？',
      )
    )
      return
    panel.close()
    apply(project)
  }
  return () => {
    render()
    panel.showModal()
    panel.scrollTop = 0
  }
}
