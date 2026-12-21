import type { Adventure } from './adventure'
export function conversation(dialog: HTMLDialogElement) {
  const line = dialog.querySelector('p')!
  const actions = dialog.querySelector('div')!
  const add = (text: string, fn: () => void) => {
    const b = document.createElement('button')
    b.textContent = text
    b.onclick = fn
    actions.append(b)
  }
  return (a: Adventure) => {
    const p = a.near
    if (!p) return
    function render(message: string) {
      if (!p) return
      const awake = a.awake(p)
      const shift =
        p.schedule === 'day'
          ? '6〜20時'
          : p.schedule === 'night'
            ? '20〜6時'
            : '終日'
      dialog.querySelector('strong')!.textContent =
        p.name + '　♥ ' + (a.friends.get(p) ?? 0) + '　' + shift
      dialog.querySelector('small')!.textContent =
        Math.floor(a.hour) +
        '時　' +
        a.coins +
        ' G　灯火 ' +
        a.lamps +
        '　砂時計 ' +
        a.clocks
      line.textContent = message
      actions.replaceChildren()
      if (!awake) {
        add('活動時間まで待つ', () => {
          a.wait(p)
          render(p.line)
        })
      } else {
        if (!a.friends.has(p))
          add('あいさつする', () => {
            a.greet(p)
            render(a.message)
          })
        if (p.count && !a.done.has(p)) {
          const label = !a.accepted.has(p)
            ? '依頼を受ける'
            : a.fruit >= p.count
              ? '星の実を届ける'
              : '必要な数を聞く'
          add(label, () => {
            a.talk()
            render(a.message)
          })
        }
        if (p.role === 'keeper' && a.done.has(p) && !a.lit.has(p)) {
          add(a.lamps ? '灯火を渡す' : '次の依頼を聞く', () => {
            a.talk()
            render(a.message)
          })
        }
        if (p.role === 'merchant') {
          const trade = (item: 'clock' | 'sell' | 'lamp') => {
            a.trade(p, item)
            render(a.message)
          }
          add('灯火を買う　' + a.price(p) + ' G', () => trade('lamp'))
          add('砂時計を買う　12 G', () => trade('clock'))
          add('砂時計を売る　＋5 G', () => trade('sell'))
        }
      }
      add('会話を終える', () => dialog.close())
    }
    a.message = a.awake(p)
      ? a.lit.has(p)
        ? '村に明かりが戻ったよ。ありがとう！'
        : p.line
      : '今は休憩中です。待つと次の活動時刻に進みます。'
    a.ttl = 4
    render(a.message)
    dialog.showModal()
  }
}
