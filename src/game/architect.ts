import {
  kinds,
  make,
  village,
  villageActors,
  type Place,
  type Kind,
} from './adventure'
import { defaults, type IslandConfig } from '../island'
export function architect(
  kit: HTMLElement,
  settings: IslandConfig,
  save: () => void,
  refresh: () => void,
  rebuild: () => void,
  status: (s: string) => void,
) {
  const tools = document.createElement('div')
  tools.innerHTML = `<div class="strip"><button id="architect">冒険　＋</button><button id="settle">村を配置</button><button id="turn">向き 0°</button></div>
 <div hidden id="plans"><div class="strip"></div><small>配置済みの同じ種類を押すと設定を変更できます。</small></div>`
  kit.insertBefore(tools, kit.querySelector('#tip'))
  const get = (id: string) => tools.querySelector<HTMLButtonElement>('#' + id)!
  const form = document.createElement('dialog')
  form.id = 'resident'
  form.innerHTML = `<form><h2>冒険の設定</h2>
 <label>名前<input name="person" maxlength="16" required></label>
 <label>セリフ・エリアのメッセージ<textarea name="line" maxlength="72" required></textarea></label>
 <label>行動<select name="motion"><option>その場で待つ</option><option>左右を歩く</option></select></label>
 <label>役割<select id="job"><option value="resident">村人</option><option value="merchant">店主</option><option value="keeper">灯火の依頼人（店主が必要）</option></select></label>
 <label>活動時間<select id="hours"><option value="always">いつでも</option><option value="day">昼 6〜20時</option><option value="night">夜 20〜6時</option></select></label>
 <label>必要な星の実（0で会話のみ）<input name="count" type="number" min="0" max="9" required></label>
 <label><span id="prize"></span><input name="reward" type="number" min="1" max="3" required></label>
 <div><button type="button" id="cancelPlace">キャンセル</button> <button id="savePlace">反映</button></div></form>`
  document.body.append(form)
  const field = (s: string) =>
    form.querySelector<HTMLInputElement>('[name="' + s + '"]')!
  form.querySelector<HTMLButtonElement>('#cancelPlace')!.onclick = () =>
    form.close()
  form.onkeydown = (e) => e.stopPropagation()
  let selected: Kind | undefined,
    turn = 0
  const buttons = new Map<Kind, HTMLButtonElement>()
  const choose = (kind?: Kind) => {
    selected = kind
    for (const [key, b] of buttons)
      b.setAttribute('aria-pressed', String(key === kind))
  }
  for (const kind of Object.keys(kinds) as Kind[]) {
    const b = document.createElement('button')
    b.textContent = kinds[kind]
    b.dataset.plan = kind
    buttons.set(kind, b)
    get('plans').querySelector('.strip')!.append(b)
    b.onclick = () => {
      choose(kind)
      kit
        .querySelectorAll('[data-paint]')
        .forEach((btn) => btn.setAttribute('aria-pressed', 'false'))
      status(kinds[kind] + 'を置く位置をタップ。消す場合は「消す」を選択')
    }
  }
  get('architect').onclick = () => {
    const area = get('plans')
    area.hidden = !area.hidden
    get('architect').textContent = area.hidden ? '冒険　＋' : '冒険　−'
    if (area.hidden)
      kit.querySelector<HTMLButtonElement>('[data-paint="C"]')!.click()
  }
  get('turn').onclick = () => {
    turn = (turn + 1) % 4
    get('turn').textContent = '向き ' + turn * 90 + '°'
  }
  get('settle').onclick = () => {
    if (
      !confirm(
        '島の地形・配置・冒険設定を星灯りの村に置き換えます。「戻す」で取り消せます。CREATE のルールは引き継ぎます。',
      )
    )
      return
    save()
    delete settings.strokes
    Object.assign(settings, defaults, {
      places: structuredClone(village),
      actors: structuredClone(villageActors),
    })
    rebuild()
    status(
      '試遊 → ミナに話す → 北の星の実を届けよう。冒険から設定を編集できます。',
    )
  }
  function paint(x: number, z: number) {
    if (!selected) return false
    const list = settings.places ?? []
    const old = list.find(
      (p) => p.kind === selected && Math.hypot(p.x - x, p.z - z) < 0.8,
    )
    if (!old && list.length >= 48) {
      status('建物と冒険の配置は合計48個までです')
      return true
    }
    const p: Place = old ? { ...old } : { ...make(selected, x, z), turn }
    const put = () => {
      save()
      settings.places = old
        ? list.map((a) => (a === old ? p : a))
        : [...list, p]
      refresh()
      status(
        kinds[p.kind] + 'を反映しました　' + settings.places.length + '/48',
      )
    }
    if (p.kind !== 'npc' && p.kind !== 'zone') {
      p.turn = turn
      put()
      return true
    }
    const npc = p.kind === 'npc'
    for (const id of ['person', 'motion', 'count'])
      field(id).parentElement!.hidden = !npc
    field('person').value = p.name
    field('line').value = p.line
    field('count').value = String(p.count)
    field('reward').value = String(p.reward)
    form.querySelector('#prize')!.textContent = npc
      ? '報酬の砂時計（1〜3個）'
      : '初回進入時の得点（100点単位、1〜3）'
    const motion = form.querySelector('select')!
    motion.selectedIndex = p.walk ? 1 : 0
    const job = form.querySelector<HTMLSelectElement>('#job')!,
      hours = form.querySelector<HTMLSelectElement>('#hours')!
    job.parentElement!.hidden = hours.parentElement!.hidden = !npc
    job.value = p.role ?? 'resident'
    hours.value = p.schedule ?? 'always'
    job.onchange = () => {
      field('count').min = job.value === 'keeper' ? '1' : '0'
    }
    field('count').min = job.value === 'keeper' ? '1' : '0'
    form.querySelector('form')!.onsubmit = (e) => {
      e.preventDefault()
      if (!field('person').value.trim() || !field('line').value.trim()) return
      p.name = field('person').value.trim()
      p.line = field('line').value.trim()
      p.count = field('count').valueAsNumber
      p.reward = field('reward').valueAsNumber
      p.walk = motion.selectedIndex === 1
      if (npc) {
        p.role = job.value as Place['role']
        p.schedule = hours.value as Place['schedule']
      }
      form.close()
      put()
    }
    form.showModal()
    return true
  }
  return {
    paint,
    clear: () => choose(),
    erase(x: number, z: number, limit: number) {
      const list = settings.places ?? [],
        distance = (p: Place) => Math.hypot(p.x - x, p.z - z)
      const target = [...list]
        .reverse()
        .sort((a, b) => distance(a) - distance(b))[0]
      if (!target || distance(target) > limit) return false
      save()
      settings.places = list.filter((p) => p !== target)
      refresh()
      status(kinds[target.kind] + 'を削除しました')
      return true
    },
  }
}
