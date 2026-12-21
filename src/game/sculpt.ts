import { architect } from './architect'
import { surface } from './adventure'
import { structure } from './buildings'
import * as T from 'three'
import {
  dispose,
  type IslandConfig,
  type Placement,
  type buildIsland,
} from '../island'
import { checkIsland, layout, interpret } from './genesis'
import type { Game } from './rules'
import { token } from './actors'
import './sculpt.css'

export function sculpt(
  scene: T.Scene,
  canvas: HTMLCanvasElement,
  game: Game,
  settings: IslandConfig,
  getLand: () => ReturnType<typeof buildIsland>,
  regenerate: () => void,
  toggle: (enabled: boolean) => void,
) {
  const ui = document.createElement('section')
  ui.id = 'genesis'
  ui.hidden = true
  ui.innerHTML = `
 <div id="genBar"><button id="returnWorld">‹ WORLD</button><b>GENESIS</b><button id="islePlay">▶ 試遊</button><button id="isleSave">3D書出</button></div>
 <div id="kit">
 <div id="paints"><button data-paint="P">▲ 自機</button><button data-paint="C">◆ 結晶</button><button data-paint="E">敵</button><button data-paint="#">壁</button><button data-paint="+">山＋</button><button data-paint="-">谷−</button><button data-paint="erase">消す</button></div>
 <div class="strip"><button id="near">＋</button><button id="far">−</button><button id="backStroke">↶ 戻す</button><button id="mapFrom">CREATEから配置</button></div>
 <div class="strip"><input id="phrase" maxlength="80" placeholder="夕方、高い山、シード47" aria-label="地形のキーワード"><button id="applyWords">反映</button></div>
 <div id="tip" role="status"></div></div>
 <div hidden id="isleTest"><button id="quitTest">‹ 試遊終了</button><iframe sandbox="allow-scripts" title="島の試遊"></iframe></div>`
  document.body.append(ui)
  const get = (s: string) => ui.querySelector<HTMLElement>('#' + s)!
  const frame = ui.querySelector('iframe')!
  const layer = new T.Group()
  layer.visible = false
  scene.add(layer)
  const cam = new T.OrthographicCamera(-20, 20, 20, -20, 0.1, 220)
  const ray = new T.Raycaster()
  let brush = 'C',
    zoom = 20,
    cx = 0,
    cz = 0
  let drag:
    | { x: number; y: number; cx: number; cz: number; id: number; pan: boolean }
    | undefined
  const snapshots: IslandConfig[] = []
  const status = (s: string) => (get('tip').textContent = s)
  const actors = () => settings.actors ?? layout(game)
  function refresh() {
    dispose(layer)
    layer.clear()
    const ground = getLand(),
      places = settings.places ?? []
    const { height } = surface(ground, places)
    for (const p of places)
      layer.add(
        structure(
          p,
          ['npc', 'fruit', 'zone'].includes(p.kind) ? height : ground.height,
        ),
      )
    for (const a of actors()) {
      const m = token(a.kind)
      m.position.set(a.x, height(a.x, a.z), a.z)
      layer.add(m)
    }
    ;(get('backStroke') as HTMLButtonElement).disabled = !snapshots.length
  }
  function save() {
    snapshots.push(structuredClone(settings))
    if (snapshots.length > 36) snapshots.shift()
  }
  function rebuild() {
    regenerate()
    refresh()
  }
  function updateCamera() {
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight)
    const hw = zoom * Math.max(1, aspect),
      hh = zoom / Math.min(1, aspect)
    Object.assign(cam, { left: -hw, right: hw, top: hh, bottom: -hh })
    cam.position.set(cx, 100, cz + 0.01)
    cam.lookAt(cx, 0, cz)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  const plans = architect(get('kit'), settings, save, refresh, rebuild, status)
  const paintButtons = ui.querySelectorAll<HTMLButtonElement>('[data-paint]')
  for (const b of paintButtons)
    b.onclick = () => {
      plans.clear()
      brush = b.dataset.paint!
      paintButtons.forEach((v) =>
        v.setAttribute('aria-pressed', String(v === b)),
      )
      status(
        brush === 'erase'
          ? 'タップで最寄りの配置を削除。地形は「戻す」で修正'
          : 'タップで配置・ドラッグで地図移動',
      )
    }
  paintButtons[1].click()
  get('near').onclick = () => (zoom = Math.max(7, zoom * 0.75))
  get('far').onclick = () => (zoom = Math.min(46, zoom / 0.75))
  get('backStroke').onclick = () => {
    const previous = snapshots.pop()
    if (!previous) return
    delete settings.strokes
    delete settings.actors
    delete settings.places
    Object.assign(settings, previous)
    rebuild()
    status('1操作戻しました')
  }
  get('mapFrom').onclick = () => {
    save()
    settings.actors = layout(game)
    refresh()
    status('CREATEの配置を取り込みました。地形は保持されます')
  }
  get('applyWords').onclick = () => {
    const change = interpret((get('phrase') as HTMLInputElement).value)
    if (!Object.keys(change).length)
      return status('対応例：夕方、山を高く、シード47、22時')
    save()
    Object.assign(settings, change)
    rebuild()
    status(
      '時刻 ' +
        settings.hour +
        '時　山 ' +
        settings.relief +
        '　シード ' +
        settings.seed,
    )
  }
  function paint(e: PointerEvent) {
    const r = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - r.left) * 2) / r.width - 1,
        1 - ((e.clientY - r.top) * 2) / r.height,
      ),
      cam,
    )
    const point = ray.intersectObject(getLand().ground, false)[0]?.point
    if (!point) return status('島に近づいてください')
    const x = Math.round(point.x * 2) / 2,
      z = Math.round(point.z * 2) / 2
    if (Math.hypot(x, z) > 38)
      return status('編集範囲は島の中心から38単位までです')
    if (plans.paint(x, z)) return
    if (brush === '+' || brush === '-') {
      if ((settings.strokes?.length ?? 0) >= 80)
        return status('地形ブラシは80回までです')
      save()
      ;(settings.strokes ??= []).push({
        x,
        z,
        r: 5,
        delta: brush === '+' ? 1.5 : -1.5,
      })
      rebuild()
      status(
        '標高 ' +
          getLand().height(x, z).toFixed(1) +
          '　残り ' +
          (80 - settings.strokes.length) +
          ' 回',
      )
      return
    }
    let list = actors()
    const distance = (a: Placement) => Math.hypot(a.x - x, a.z - z)
    if (brush === 'erase') {
      const nearest = [...list]
        .filter((a) => a.kind !== 'P' && distance(a) < 1.6)
        .sort((a, b) => distance(a) - distance(b))[0]
      if (plans.erase(x, z, nearest ? distance(nearest) : 1.5)) return
      if (!nearest)
        return status('削除する配置を選んでください。自機は移動できます')
      save()
      settings.actors = list.filter((a) => a !== nearest)
    } else {
      if (brush === 'P') list = list.filter((a) => a.kind !== 'P')
      if (list.length >= 100) return status('配置は合計100個までです')
      if (brush === 'E' && list.filter((a) => a.kind === 'E').length >= 8)
        return status('敵は8機までです')
      if (surface(getLand(), settings.places ?? []).height(x, z) < -1.53)
        return status('陸地に配置してください')
      if (list.some((a) => distance(a) < 1))
        return status('ほかの配置から1単位以上離してください')
      save()
      settings.actors = [...list, { kind: brush as Placement['kind'], x, z }]
    }
    refresh()
    status('配置 ' + actors().length + '　X ' + x + '　Z ' + z)
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (ui.hidden || drag) return
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, cx, cz, id: e.pointerId, pan: false }
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (Math.hypot(dx, dy) > 6) drag.pan = true
    if (drag.pan) {
      const scale = (cam.right - cam.left) / canvas.clientWidth
      cx = T.MathUtils.clamp(drag.cx - dx * scale, -38, 38)
      cz = T.MathUtils.clamp(drag.cz - dy * scale, -38, 38)
    }
  })
  canvas.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return
    const click = !drag.pan
    drag = undefined
    if (click && !ui.hidden) paint(e)
  })
  canvas.addEventListener('pointercancel', () => (drag = undefined))
  async function play(download: boolean) {
    const problem = checkIsland(getLand(), actors(), game, settings.places)
    if (problem) return status(problem)
    try {
      const { islandHTML } = await import('./isleExport')
      if (ui.hidden) return
      const html = islandHTML(game, settings)
      if (download) {
        const a = document.createElement('a')
        a.download = 'Genesis.html'
        a.href = URL.createObjectURL(
          new Blob([html], { type: 'text/html;charset=utf-8' }),
        )
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 30000)
      } else {
        get('isleTest').hidden = false
        frame.srcdoc = html
      }
    } catch {
      status('ゲームを準備できません。再読み込みしてお試しください')
    }
  }
  get('islePlay').onclick = () => play(false)
  get('isleSave').onclick = () => play(true)
  const finish = () => {
    get('isleTest').hidden = true
    frame.removeAttribute('srcdoc')
  }
  get('quitTest').onclick = finish
  function close() {
    if (!get('isleTest').hidden) return finish()
    ui.hidden = true
    layer.visible = false
    drag = undefined
    toggle(false)
  }
  get('returnWorld').onclick = close
  return {
    cam,
    close,
    updateCamera,
    get active() {
      return !ui.hidden
    },
    get testing() {
      return !get('isleTest').hidden
    },
    open() {
      ui.hidden = false
      layer.visible = true
      zoom = 14
      cx = cz = 0
      snapshots.length = 0
      toggle(true)
      refresh()
      updateCamera()
      status('タップで配置・ドラッグで地図移動。ルールはCREATEと共有')
    },
  }
}
