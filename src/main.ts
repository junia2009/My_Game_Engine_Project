import { encodeScene, parseScene, storageKey, maxBytes } from './scene'
import R from '@dimforge/rapier3d-compat'
import { Simulation, dt, type Item, type Shape } from './simulation'
import { viewport } from './viewport'

const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const button = (id: string) => el(id) as HTMLButtonElement
const names = { ball: '球', box: '箱', drum: '円柱' }

async function boot() {
  await R.init()
  const items: Item[] = []
  let selected: Item | undefined
  let sim: Simulation | undefined
  let running = false,
    elapsed = 0
  const list = el('objects') as HTMLSelectElement
  const view = viewport(el('stage'), (item) => {
    selected = item
    refresh()
  })
  const creators = document.querySelectorAll<HTMLButtonElement>('[data-kind]')
  const gravity = input('gravity')
  gravity.oninput = () => (el('g').textContent = gravity.value + ' m/s²')
  gravity.dispatchEvent(new Event('input'))

  const notice = (message: string) => (el('notice').textContent = message)
  const timeline = input('timeline')
  const setGravity = (g: number) => {
    gravity.value = String(g)
    gravity.dispatchEvent(new Event('input'))
  }
  const serialize = () => encodeScene(items, gravity.valueAsNumber)
  function restore(raw: string) {
    if (sim) return
    const data = parseScene(raw)
    if (!confirm('現在の編集内容を読み込んだシーンに置き換えますか？')) return
    for (const item of items) view.remove(item)
    items.splice(0, items.length, ...data.items)
    items.forEach((item) => view.add(item))
    selected = items.at(-1)
    setGravity(data.gravity)
    refresh()
    notice('シーンを読み込みました')
  }
  button('save').onclick = () => {
    try {
      if (
        localStorage.getItem(storageKey) &&
        !confirm('ブラウザ内の保存データを上書きしますか？')
      )
        return
      localStorage.setItem(storageKey, serialize())
      notice('このブラウザに保存しました')
    } catch {
      notice('保存できません。書出をお試しください')
    }
  }
  button('load').onclick = () => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (!raw) return notice('保存データがありません')
      restore(raw)
    } catch {
      notice('保存データを読み込めません')
    }
  }
  button('export').onclick = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([serialize()], { type: 'application/json' }),
    )
    a.download = 'Foundry.stark'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }
  const file = input('file')
  button('import').onclick = () => file.click()
  file.onchange = async () => {
    const f = file.files?.[0]
    file.value = ''
    if (!f) return
    try {
      if (f.size > maxBytes) throw Error()
      restore(await f.text())
    } catch {
      notice('無効なシーンです。形式や容量を確認してください')
    }
  }
  timeline.oninput = () => {
    if (!sim) return
    running = false
    const g = sim.seek(timeline.valueAsNumber)
    if (g !== undefined) setGravity(g)
    refresh()
  }

  function refresh() {
    for (const id of ['save', 'load', 'import', 'export'])
      button(id).disabled = !!sim

    el('mode').textContent = running ? 'LIVE' : sim ? 'PAUSED' : 'EDIT'
    button('play').textContent = running ? 'Ⅱ 一時停止' : '▶ 再生'
    button('play').disabled = !selected
    button('step').disabled = running || !selected
    button('reset').disabled = !sim
    button('remove').disabled = !!sim || !selected
    creators.forEach((b) => (b.disabled = !!sim || items.length >= 100))
    el('count').textContent = items.length + ' / 100'
    list.replaceChildren(
      ...items.map(
        (item, i) => new Option(names[item.kind] + '　' + (i + 1), String(i)),
      ),
    )
    list.disabled = !selected
    if (selected) list.selectedIndex = items.indexOf(selected)
    const fields = el('fields')
    fields.replaceChildren()
    const item = selected
    if (!item) return
    const specs = [
      ['x', 'X', -6, 6, 0.1],
      ['y', 'Y', item.radius, 12, 0.1],
      ['z', 'Z', -6, 6, 0.1],
      ['radius', 'サイズ', 0.2, 2, 0.1],
      ['yaw', '回転 Y°', -180, 180, 1],
      ['bounce', '反発', 0, 1, 0.05],
    ] as const
    for (const [key, title, min, max, step] of specs) {
      const label = document.createElement('label')
      const out = document.createElement('output')
      const range = document.createElement('input')
      label.append(title, out, range)
      fields.append(label)
      out.value = String(item[key])
      Object.assign(range, {
        type: 'range',
        id: key,
        min,
        max,
        step,
        value: item[key],
        disabled: !!sim,
      })
      range.oninput = () => {
        item[key] = range.valueAsNumber
        out.value = range.value
        if (key === 'radius') {
          input('y').min = range.value
          input('y').dispatchEvent(new Event('input'))
        }
      }
    }
    const color = document.createElement('input')
    Object.assign(color, { type: 'color', value: item.color, disabled: !!sim })
    color.oninput = () => (item.color = color.value)
    const label = document.createElement('label')
    label.append('カラー', color)
    fields.append(label)
  }

  function add(kind: Shape, x: number, y: number, z: number, color: string) {
    selected = { kind, x, y, z, color, radius: 0.8, yaw: 0, bounce: 0.65 }
    items.push(selected)
    view.add(selected)
    refresh()
  }
  add('box', -2, 1, 0, '#536dd9')
  add('drum', 2, 1.6, 0, '#ff945e')
  add('ball', 0, 4, 0, '#36d9ff')
  creators.forEach(
    (b) =>
      (b.onclick = () => {
        let i = 0
        while (
          i < 99 &&
          items.some(
            (o) =>
              o.x === ((i % 5) - 2) * 2 &&
              o.y === 6 + Math.floor(i / 25) * 2 &&
              o.z === ((Math.floor(i / 5) % 5) - 2) * 2,
          )
        )
          i++
        add(
          b.dataset.kind as Shape,
          ((i % 5) - 2) * 2,
          6 + Math.floor(i / 25) * 2,
          ((Math.floor(i / 5) % 5) - 2) * 2,
          '#65efd7',
        )
      }),
  )
  list.onchange = () => {
    selected = items[list.selectedIndex]
    refresh()
  }
  button('remove').onclick = () => {
    if (!selected || sim) return
    view.remove(selected)
    items.splice(items.indexOf(selected), 1)
    selected = items.at(-1)
    refresh()
  }
  button('home').onclick = view.home
  button('play').onclick = () => {
    sim ??= new Simulation(items)
    running = !running
    elapsed = 0
    last = performance.now()
    refresh()
  }
  button('step').onclick = () => {
    sim ??= new Simulation(items)
    sim.step(gravity.valueAsNumber)
    refresh()
  }
  button('reset').onclick = () => {
    running = false
    sim?.dispose()
    sim = undefined
    refresh()
  }
  let last = performance.now(),
    sample = last,
    frames = 0
  function frame(now: number) {
    if (running && sim) {
      elapsed += Math.min(0.1, Math.max(0, (now - last) / 1000))
      while (elapsed >= dt) {
        sim.step(gravity.valueAsNumber)
        elapsed -= dt
      }
    }
    last = now
    const calls = view.draw(selected, sim)
    const y =
      selected && (sim ? sim.body(selected).translation().y : selected.y)
    el('clock').textContent =
      ((sim?.ticks ?? 0) * dt).toFixed(2) + ' s　Y ' + (y?.toFixed(2) ?? '—')
    const end = sim?.end ?? 0
    timeline.disabled = !end
    timeline.min = String(sim?.start ?? 0)
    timeline.max = String(end)
    timeline.value = String(sim?.ticks ?? 0)
    el('span').textContent = !end
      ? '再生で記録開始'
      : sim && sim.ticks < end
        ? '再生・コマ送りで以降を上書き'
        : ((sim?.start ?? 0) * dt).toFixed(2) +
          ' – ' +
          (end * dt).toFixed(2) +
          ' s'
    frames++
    if (now - sample >= 750) {
      const ms = (now - sample) / frames
      el('stats').textContent =
        Math.round(1000 / ms) +
        ' FPS · ' +
        ms.toFixed(1) +
        ' ms · ' +
        calls +
        ' calls'
      sample = now
      frames = 0
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
boot().catch((error) => {
  el('mode').textContent =
    '起動失敗。WebGL 2 対応環境で再読み込みしてください。'
  el('stats').textContent = 'OFFLINE'
  console.error(error)
})
