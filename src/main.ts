import { scenePreview } from './game/fromScene'
import { guide } from './guide'
import { demo, type Game } from './game/rules'
import { defaults, type IslandConfig } from './island'
import { History, transform, below, unlink, type Pose } from './editor'
import type { Tool } from './viewport'
import { encodeScene, parseScene, storageKey, maxBytes } from './scene'
import R from '@dimforge/rapier3d-compat'
import { Simulation, dt, type Item, type Shape } from './simulation'
import { viewport } from './viewport'

const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const button = (id: string) => el(id) as HTMLButtonElement
const names = { ball: '球', box: '箱', drum: '円柱' }

const coach = guide()
async function boot() {
  await R.init()
  const items: Item[] = []
  let selected: Item | undefined
  let sim: Simulation | undefined
  let running = false,
    elapsed = 0
  const list = el('objects') as HTMLSelectElement
  const history = new History()
  const idx = () => (selected ? items.indexOf(selected) : -1)
  const parent = el('parent') as HTMLSelectElement
  const finish = el('finish') as HTMLSelectElement
  const tools = document.querySelectorAll<HTMLButtonElement>('[data-tool]')
  const view = viewport(
    el('stage'),
    (item) => {
      selected = item
      refresh()
    },
    (pose) => {
      if (!sim && selected) {
        apply(pose)
        syncFields()
      }
    },
    () => {
      if (!sim) {
        commit()
        refresh()
      }
    },
  )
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
  const settings = { ...defaults }
  const game = structuredClone(demo)
  let creating = false
  let showCreator: (() => void) | undefined
  button('creatorBtn').onclick = () => openCreator()
  button('makeGame').onclick = () => {
    if (sim || exploring || creating || loading) return
    scenePreview(items, game, !!settings.actors, (map) =>
      openCreator(undefined, map),
    )
  }
  coach.connect((project) => openCreator(project))
  async function openCreator(
    project?: ReturnType<typeof import('./game/starters').generate>,
    map?: string,
  ) {
    if (sim || exploring || creating || loading) return
    creating = true
    try {
      if (!showCreator) {
        const { createEditor } = await import('./game/creator')
        showCreator = createEditor(
          game,
          () => {
            creating = false
            commit()
            refresh()
            notice('ゲーム設定を反映しました。保存は手動です')
            coach.closed()
          },
          coach,
        )
      }
      if (sim || exploring) {
        creating = false
        return
      }
      if (project) {
        commit()
        Object.assign(game, project.game)
        delete settings.actors
        delete settings.places
        delete settings.strokes
        Object.assign(settings, project.world)
        commit()
      }
      if (map) {
        commit()
        game.map = map
        commit()
      }
      showCreator()
      coach.opened()
    } catch (error) {
      creating = false
      coach.end()
      notice('CREATEを開けませんでした')
      console.error(error)
    }
  }
  let world: ReturnType<typeof import('./world').createWorld> | undefined
  let exploring = false,
    loading = false
  const exit = () => {
    world?.close()
    exploring = false
    view.explore(false)
    commit()
    refresh()
  }
  button('world').onclick = async () => {
    if (sim || loading || creating) return
    loading = true
    button('world').disabled = true
    try {
      if (!world)
        world = (await import('./world')).createWorld(
          view.renderer,
          settings,
          game,
          exit,
        )
      if (sim) return
      view.draw(selected)
      view.explore(true)
      world.open(view.objects())
      exploring = true
    } catch (error) {
      exit()
      notice('島を起動できませんでした')
      console.error(error)
    } finally {
      loading = false
      button('world').disabled = !!sim
    }
  }
  const serialize = () =>
    encodeScene(items, gravity.valueAsNumber, settings, game)
  function syncFields() {
    if (!selected) return
    for (const k of ['x', 'y', 'z', 'yaw', 'radius', 'bounce'] as const) {
      const range = input(k)
      if (k === 'y') range.min = String(selected.radius)
      range.value = String(selected[k])
      range.previousElementSibling!.textContent = range.value
    }
  }
  function apply(p: Partial<Pose>) {
    if (!transform(items, history.current.items, idx(), p)) {
      notice('範囲外です。子の位置・サイズも確認してください')
      syncFields()
    } else notice('編集中　・　ブラウザ保存は手動です')
  }
  function buttons() {
    button('undo').disabled = !!sim || !history.canUndo
    button('redo').disabled = !!sim || !history.canRedo
  }
  function commit() {
    history.record({
      items,
      gravity: gravity.valueAsNumber,
      index: idx(),
      world: settings,
      game,
    })
    buttons()
  }
  function replace(data: {
    items: Item[]
    gravity: number
    index?: number
    game?: Game
    world?: IslandConfig
  }) {
    Object.assign(game, structuredClone(data.game ?? demo))
    delete settings.actors
    delete settings.places
    delete settings.strokes
    Object.assign(settings, structuredClone(data.world ?? defaults))
    items.forEach((item) => view.remove(item))
    items.splice(0, items.length, ...data.items)
    items.forEach((item) => view.add(item))
    selected = items[data.index ?? items.length - 1]
    setGravity(data.gravity)
    refresh()
  }
  function travel(delta: 1 | -1) {
    if (sim) return
    const state = history.move(delta)
    if (state) {
      replace(state)
      notice(delta < 0 ? '元に戻しました' : 'やり直しました')
    }
  }
  button('undo').onclick = () => travel(-1)
  button('redo').onclick = () => travel(1)
  gravity.onchange = () => {
    if (!sim) commit()
  }
  window.addEventListener('keydown', (e) => {
    if (
      document.querySelector('dialog[open]') ||
      creating ||
      exploring ||
      sim ||
      !(e.ctrlKey || e.metaKey) ||
      e.key.toLowerCase() !== 'z'
    )
      return
    e.preventDefault()
    travel(e.shiftKey ? 1 : -1)
  })
  for (const b of tools)
    b.onclick = () => {
      for (const other of tools)
        other.setAttribute('aria-pressed', String(b === other))
      view.tool(b.dataset.tool as Tool)
    }
  parent.onchange = () => {
    if (!selected || sim) return
    if (parent.value === '') delete selected.parent
    else selected.parent = Number(parent.value)
    commit()
    refresh()
  }
  finish.onchange = () => {
    if (!selected || sim) return
    selected.finish = finish.value as Item['finish']
    commit()
  }
  function restore(raw: string) {
    if (sim) return
    const data = parseScene(raw)
    if (!confirm('現在の編集内容を読み込んだシーンに置き換えますか？')) return
    replace(data)
    commit()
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
      coach.saved()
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
    coach.end()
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
    button('makeGame').hidden = !!sim
    button('makeGame').disabled = !!sim
    button('creatorBtn').disabled = !!sim
    button('world').disabled = !!sim || loading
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
    buttons()
    tools.forEach((b) => (b.disabled = !!sim || !selected))
    parent.disabled = finish.disabled = !!sim || !selected
    const title = (i: number) => names[items[i].kind] + ' ' + (i + 1)
    parent.replaceChildren(new Option('なし', ''))
    list.replaceChildren()
    const tree = el('tree')
    tree.replaceChildren()
    function branch(root?: number, depth = 0) {
      items.forEach((obj, i) => {
        if (obj.parent !== root) return
        list.add(new Option('　'.repeat(depth) + title(i), String(i)))
        const row = document.createElement('button')
        row.style.paddingLeft = 12 + depth * 12 + 'px'
        row.textContent = (depth ? '└ ' : '') + title(i)
        row.style.setProperty('--swatch', obj.color)
        row.setAttribute('aria-pressed', String(selected === obj))
        row.onclick = () => {
          selected = obj
          refresh()
        }
        tree.append(row)
        if (!below(items, i, idx())) parent.add(new Option(title(i), String(i)))
        branch(i, depth + 1)
      })
    }
    branch()
    list.disabled = !selected
    list.value = String(idx())
    parent.value = String(selected?.parent ?? '')
    finish.value = selected?.finish ?? 'standard'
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
      range.onchange = commit
      range.oninput = () => {
        const value = range.valueAsNumber
        if (key === 'bounce') item.bounce = value
        else if (key === 'radius')
          apply({
            radius: value,
            y: Math.max(history.current.items[idx()].y, value),
          })
        else apply({ [key]: value })
        syncFields()
      }
    }
    const color = document.createElement('input')
    Object.assign(color, { type: 'color', value: item.color, disabled: !!sim })
    color.onchange = () => {
      commit()
      refresh()
    }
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
  commit()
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
        commit()
      }),
  )
  list.onchange = () => {
    selected = items[Number(list.value)]
    refresh()
  }
  button('remove').onclick = () => {
    if (!selected || sim) return
    unlink(items, idx())
    view.remove(selected)
    items.splice(items.indexOf(selected), 1)
    selected = items.at(-1)
    commit()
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
    commit()
    refresh()
  }
  let last = performance.now(),
    sample = last,
    frames = 0
  function frame(now: number) {
    if (creating) {
      sample = last = now
      frames = 0
      requestAnimationFrame(frame)
      return
    }
    if (exploring && world) {
      world.render()
      sample = last = now
      frames = 0
      requestAnimationFrame(frame)
      return
    }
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
  coach.failed()
  console.error(error)
})
