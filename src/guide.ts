import { installPanel } from './pwa'
import './guide.css'
import { chooser } from './game/chooser'
import type { generate } from './game/starters'
const key = 'stark.guide.v1'
const by = (id: string) => document.getElementById(id)!
const btn = (id: string) => by(id) as HTMLButtonElement
export function guide() {
  let use: ((project: ReturnType<typeof generate>) => void) | undefined
  const welcome = document.createElement('section')
  welcome.id = 'welcome'
  welcome.innerHTML =
    '<b>新しいゲーム</b><a href="./isle.html" target="_blank" rel="noopener">▶ 作例で遊ぶ ↗</a><button id="tryCreate" disabled>ジャンルから作る</button><button id="skipGuide" aria-label="案内を閉じる">×</button>'
  document.querySelector('header')!.after(welcome)
  try {
    welcome.hidden = localStorage.getItem(key) === 'done'
  } catch {}
  const dismiss = () => {
    welcome.hidden = true
    try {
      localStorage.setItem(key, 'done')
    } catch {}
  }
  const info = document.createElement('dialog')
  info.id = 'manual'
  info.setAttribute('aria-labelledby', 'manualTitle')
  info.innerHTML = `<button id="closeHelp" aria-label="使い方を閉じる">×</button>
 <small>STARK ENGINE　/　QUICK START</small>
 <h1 id="manualTitle">何から始めますか？</h1>
 <p id="support">起動中です…</p>
 <button id="fromGenre">ジャンルから作る</button>
 <button id="learn" disabled>◆ 結晶を置いてゲームを作る　→</button>
 <p>CREATE でマスを編集し、試遊して保存するまでを案内します。今の作品を使うので、必要なら先に「書出」で控えを残してください。</p>
 <h2>作例で遊ぶ</h2><p>黄色い結晶を集め、赤い敵から逃げよう。方向ボタンまたは矢印キーで移動します。</p>
 <a href="./isle.html" target="_blank" rel="noopener">3Dの島 ↗</a>　<a href="./lumen.html" target="_blank" rel="noopener">9×9の迷路 ↗</a>　<a href="./village.html" target="_blank" rel="noopener">星灯りの村 ↗</a>
 <h2>島を作る　/　WORLD</h2><p>「WORLD」→「GENESIS」で島を開きます。「冒険」→「村を配置」で作例を読み込み、「NPC」を選んで人物をタップすると依頼を編集できます。ドラッグで地図を動かし、「試遊」で確認できます。</p>
 <h2>中央の配置から作る　/　EDIT</h2><p>球は結晶、箱は壁、円柱は追跡機になります。「配置からゲームを作る」で配置を確認し、CREATEに反映して「試遊」。ジャンルから始める場合はその設定を先に選びます。変換は手動です。</p>
 <h2>物理を試す　/　STUDIO</h2><p>「＋ 球」→「再生」で落下を観察。再生を止めて CHRONOS のバーを動かすと巻き戻せます。「編集に戻る」で実験を終了します。</p>
 <h2>続きを作る・人に渡す</h2><p>「保存」はこのブラウザに1件。次回は「復元」を押します。「書出」と「読込」は編集用の .stark ファイル。「HTML書出」「3D書出」は遊ぶ人に渡すゲームです。</p>`
  document.body.append(info)
  installPanel(info)
  by("support").after(by("appInstall"))
  const hint = document.createElement('div')
  hint.id = 'coach'
  hint.innerHTML =
    '<b></b><span role="status"></span><button aria-label="ガイドを終了">終了</button>'
  const step = (n: number, text: string, target?: HTMLElement | null) => {
    document
      .querySelectorAll('.nextAction')
      .forEach((el) => el.classList.remove('nextAction'))
    target?.classList.add('nextAction')
    hint.querySelector('b')!.textContent = n + '/4'
    hint.querySelector('span')!.textContent = text
  }
  let active = false,
    placed = false,
    previewed = false,
    failed = false
  function end() {
    active = false
    step(0, '')
    hint.remove()
  }
  hint.querySelector('button')!.onclick = end
  function support() {
    const busy = btn('creatorBtn').disabled
    by('support').textContent = failed
      ? 'WebGL 2 を起動できません。対応ブラウザで開き直してください。作例も WebGL 2 が必要です。'
      : busy
        ? '起動完了を待つか、実験中なら「編集に戻る」を押してください。'
        : ''
    btn('fromGenre').disabled = busy
    btn('learn').disabled = busy
    btn('tryCreate').disabled = busy
  }
  btn('help').onclick = () => {
    support()
    info.showModal()
    info.scrollTop = 0
  }
  btn('closeHelp').onclick = () => info.close()
  btn('skipGuide').onclick = dismiss
  btn('learn').onclick = () => {
    if (btn('creatorBtn').disabled) return
    info.close()
    end()
    active = true
    placed = previewed = false
    btn('creatorBtn').click()
  }
  const pick = chooser(
    (project) => {
      end()
      dismiss()
      use?.(project)
    },
    () => btn('learn').click(),
  )
  btn('fromGenre').onclick = btn('tryCreate').onclick = () => {
    info.close()
    pick()
  }
  new MutationObserver(support).observe(btn('creatorBtn'), {
    attributes: true,
    attributeFilter: ['disabled'],
  })
  return {
    connect(handler: NonNullable<typeof use>) {
      use = handler
    },
    failed() {
      failed = true
      support()
      welcome.hidden = false
      by('tryCreate').textContent = 'WebGL 2 が必要です'
      welcome.querySelector('a')!.hidden = true
    },
    opened() {
      if (!active) return
      if (previewed) return end()
      dismiss()
      by('creator').querySelector('.cbar')!.after(hint)
      by('creator')
        .querySelector<HTMLButtonElement>('[data-brush="C"]')!
        .click()
      const cells = [...by('board').querySelectorAll('button')]
      const hero = cells.findIndex((b) => b.dataset.tile === 'P')
      const empty =
        [hero - 1, hero + 1, hero - 9, hero + 9]
          .filter((i) => Math.abs((i % 9) - (hero % 9)) <= 1)
          .map((i) => cells[i])
          .find((b) => b?.dataset.tile === '.') ??
        cells.find((b) => b.dataset.tile === '.')
      if (empty)
        step(
          1,
          '光る空きマスを押して結晶を置こう。ほかの空きマスでもOK。',
          empty,
        )
      else step(1, '「消去」で空きを作り、「結晶」で置き直そう。')
    },
    placed(cell: number, map: string) {
      if (!active) return
      placed = true
      const direction: Record<number, string> = {
        [-1]: '◀',
        1: '▶',
        [-9]: '▲',
        9: '▼',
      }
      const arrow = direction[cell - map.indexOf('P')]
      step(
        2,
        arrow
          ? '「試遊」→「スタート」→「' +
              arrow +
              '」で結晶を取ろう。「試遊終了」で戻れます。'
          : '「試遊」→「スタート」。動かしたら「試遊終了」で戻ろう。',
        by('preview'),
      )
    },
    tested() {
      if (active && placed) {
        previewed = true
        step(
          3,
          '「編集へ」で戻ろう。遊べるファイルは「HTML書出」で作れます。',
          by('done'),
        )
      }
    },
    closed() {
      if (!active || !previewed) return end()
      welcome.after(hint)
      step(
        4,
        '「保存」でこのブラウザに記録。既存の保存を残すなら「書出」で別ファイルに。',
        by('save'),
      )
    },
    saved() {
      if (active) {
        end()
        by('notice').textContent = '保存完了！ 次回は「復元」で再開できます。'
      }
    },
    end,
  }
}
export type Guide = ReturnType<typeof guide>
