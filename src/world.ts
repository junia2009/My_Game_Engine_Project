import type { Game } from './game/rules'
import { sculpt } from './game/sculpt'
import { Evolve, Trail, type Barrier } from './evolve'
import { Probe } from './probe'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { buildIsland, dispose, seaLevel, type IslandConfig } from './island'
import { skyAndSea } from './sky'

const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const button = (id: string) => el(id) as HTMLButtonElement

export function createWorld(
  renderer: T.WebGLRenderer,
  settings: IslandConfig,
  game: Game,
  exit: () => void,
) {
  const canvas = renderer.domElement
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(55, 1, 0.06, 600)
  const updateSky = skyAndSea(scene)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enabled = false
  orbit.enablePan = false
  orbit.minDistance = 14
  orbit.maxDistance = 115
  orbit.maxPolarAngle = 1.35
  let island = buildIsland(settings)
  let generated = JSON.stringify([
    settings.seed,
    settings.relief,
    settings.strokes,
  ])
  scene.add(island.group)
  let active = false,
    walking = false,
    auto = false,
    angle = 0,
    tilt = 0,
    seconds = 0,
    last = 0
  const evolve = new Evolve()
  let adaptive = true
  const perf = el('perf')
  const label = ['高', '中', '軽量']
  const qualityLabel = () => {
    button('lite').textContent = adaptive
      ? '自動・' + label[evolve.level]
      : label[evolve.level]
    button('lite').setAttribute('aria-pressed', String(!adaptive))
  }
  button('lite').onclick = () => {
    if (adaptive) {
      adaptive = false
      evolve.level = 2
    } else if (evolve.level === 2) evolve.level = 0
    else adaptive = true
    evolve.reset()
    qualityLabel()
  }
  const marker = new T.Mesh(
    new T.SphereGeometry(0.65, 18, 14),
    new T.MeshStandardMaterial({ color: 0xff5020, emissive: 0xb72e00 }),
  )
  marker.visible = false
  marker.castShadow = true
  scene.add(marker)
  let probe: Probe | undefined
  function clearProbe() {
    probe?.dispose()
    probe = undefined
    marker.visible = false
  }
  button('drop').onclick = () => {
    const x = -13,
      z = -14
    if (!probe) probe = new Probe(island, x, z)
    else probe.drop(island.height(x, z) + 6, x, z)
    marker.visible = true
  }
  const keys = new Set<string>()
  const clear = () => {
    keys.clear()
    drag = undefined
  }
  let drag: { id: number; x: number; y: number } | undefined
  let model: T.Group | undefined
  const previews = new T.Group()
  scene.add(previews)
  let trail: Trail
  function trails() {
    const obstacles: Barrier[] = [...island.barriers]
    for (const object of previews.children) {
      const { x, y, z } = object.position
      const r = object.scale.x
      obstacles.push({ x, z, r, bottom: y - r, top: y + r, kind: 'object' })
    }
    trail = new Trail(island.height, seaLevel + 0.12, obstacles)
  }
  function regenerate() {
    clearProbe()
    const id = JSON.stringify([
      settings.seed,
      settings.relief,
      settings.strokes,
    ])
    if (id === generated) {
      trails()
      overview()
      return
    }
    const next = buildIsland(settings)
    generated = id
    scene.remove(island.group)
    dispose(island.group)
    island = next
    scene.add(island.group)
    trails()
    overview()
  }
  const sculptor = sculpt(
    scene,
    canvas,
    game,
    settings,
    () => island,
    regenerate,
    (enabled) => {
      clearProbe()
      el('worldUI').hidden = enabled
      previews.visible = !enabled
      if (model) model.visible = !enabled
      if (enabled) {
        orbit.enabled = false
        if (auto) button('cycle').click()
      } else {
        input('seed').value = String(settings.seed)
        input('relief').value = el('rise').textContent = String(settings.relief)
        overview()
      }
    },
  )
  button('gen').onclick = () => sculptor.open()
  function overview() {
    walking = false
    clear()
    el('worldUI').classList.remove('walking')
    button('walk').textContent = '島を歩く'
    camera.position.set(34, 36, 65)
    if (canvas.clientWidth < canvas.clientHeight)
      camera.position.set(39, 52, 87)
    camera.fov = 55
    orbit.target.set(0, 1, 0)
    orbit.enabled = active && !sculptor.active
    orbit.update()
  }
  button('walk').onclick = () => {
    if (walking) return overview()
    walking = true
    orbit.enabled = false
    angle = 0
    tilt = -0.08
    const start = trail.spawn()
    camera.position.set(start.x, 1.65, start.z)
    camera.fov = 70
    el('worldUI').classList.add('walking')
    button('walk').textContent = '上空へ'
  }
  button('back').onclick = exit
  button('cycle').onclick = () => {
    auto = !auto
    button('cycle').setAttribute('aria-pressed', String(auto))
    button('cycle').textContent = auto ? '時刻固定' : '自動運行'
  }
  input('hour').oninput = () => {
    if (auto) button('cycle').click()
    settings.hour = input('hour').valueAsNumber
  }
  input('relief').oninput = () =>
    (el('rise').textContent = input('relief').value)
  input('relief').onchange = () => {
    settings.relief = input('relief').valueAsNumber
    regenerate()
  }
  input('seed').onchange = () => {
    const value = input('seed').valueAsNumber
    if (!Number.isInteger(value) || value < 0 || value > 999999) {
      input('seed').value = String(settings.seed)
      return
    }
    settings.seed = value
    regenerate()
  }
  button('random').onclick = () => {
    input('seed').value = String(Math.floor(Math.random() * 1000000))
    input('seed').dispatchEvent(new Event('change'))
  }
  window.addEventListener('keydown', (e) => {
    if (!active) return
    if (e.key === 'Escape') {
      if (sculptor.active) sculptor.close()
      else exit()
      return
    }
    if (!walking || e.ctrlKey || e.metaKey || e.target === input('seed')) return
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
      keys.add(e.code)
      e.preventDefault()
    }
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', clear)
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-move]')) {
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId)
      keys.add(b.dataset.move!)
    }
    b.onlostpointercapture = () => keys.delete(b.dataset.move!)
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!walking || drag) return
    button('walk').focus()
    canvas.setPointerCapture(e.pointerId)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!walking || drag?.id !== e.pointerId) return
    angle -= (e.clientX - drag.x) * 0.005
    tilt = T.MathUtils.clamp(tilt - (e.clientY - drag.y) * 0.005, -1.38, 1.38)
    drag.x = e.clientX
    drag.y = e.clientY
  })
  canvas.addEventListener('lostpointercapture', (e) => {
    if (drag?.id === e.pointerId) drag = undefined
  })
  function walk(dt: number) {
    const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'))
    const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
    const step = (dt * 5) / Math.max(1, Math.hypot(forward, right))
    const pos = camera.position
    const next = trail.move(
      pos.x,
      pos.z,
      step * (right * Math.cos(angle) - forward * Math.sin(angle)),
      step * (-right * Math.sin(angle) - forward * Math.cos(angle)),
    )
    pos.set(next.x, next.h + 1.65, next.z)
    camera.rotation.set(tilt, angle, 0, 'YXZ')
  }
  function removeModel() {
    if (model) {
      scene.remove(model)
      dispose(model)
      model = undefined
    }
    el('asset').textContent = '中央に配置・保存対象外'
    button('discard').disabled = true
  }
  button('discard').onclick = removeModel
  button('pick').onclick = () => input('glb').click()
  input('glb').onchange = async () => {
    const file = input('glb').files?.[0]
    input('glb').value = ''
    if (!file) return
    button('pick').disabled = button('discard').disabled = true
    el('asset').textContent = '読み込み中…'
    try {
      const { loadModel } = await import('./model')
      const result = await loadModel(file)
      if (!active) {
        dispose(result)
        return
      }
      removeModel()
      model = result
      model.visible = !sculptor.active
      scene.add(model)
      el('asset').textContent = file.name + '（保存対象外）'
    } catch {
      el('asset').textContent = '読み込み不可。単体GLB・16 MB以内を確認'
    } finally {
      button('pick').disabled = false
      button('discard').disabled = !model
    }
  }
  return {
    open(objects: Iterable<T.Mesh>) {
      active = true
      evolve.reset()
      qualityLabel()
      perf.textContent = '計測中…'
      renderer.info.autoReset = false
      last = performance.now()
      ;(el('options') as HTMLDetailsElement).open = window.innerWidth > 740
      document.body.classList.add('world')
      el('worldUI').hidden = false
      input('seed').value = String(settings.seed)
      input('relief').value = el('rise').textContent = String(settings.relief)
      previews.clear()
      for (const mesh of objects) {
        const copy = new T.Mesh(mesh.geometry, mesh.material)
        copy.position.copy(mesh.position)
        copy.scale.copy(mesh.scale)
        copy.quaternion.copy(mesh.quaternion)
        copy.castShadow = mesh.castShadow
        copy.receiveShadow = true
        previews.add(copy)
      }
      regenerate()
      button('walk').focus()
    },
    close() {
      active = walking = orbit.enabled = false
      clear()
      clearProbe()
      renderer.info.autoReset = true
      renderer.info.reset()
      if (auto) button('cycle').click()
      previews.clear()
      el('worldUI').hidden = true
      document.body.classList.remove('world')
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
      button('world').focus()
    },
    render() {
      if (sculptor.testing) {
        last = performance.now()
        return
      }
      const now = performance.now(),
        dt = Math.min(0.1, (now - last) / 1000)
      // Long frames reset automatic quality sampling. Keep the HUD current
      // without feeding suspended-tab gaps into adaptive quality.
      const ms = now - last
      const measurement = evolve.sample(ms, adaptive)
      const reading =
        measurement ?? (ms > 1500 ? { ms, fps: 1000 / ms } : undefined)
      seconds += dt
      last = now
      if (auto) settings.hour = (settings.hour + dt * 0.2) % 24
      const minute = Math.floor(settings.hour * 60 + 0.00001) % 1440
      input('hour').value = String(minute / 60)
      el('solar').textContent = [Math.floor(minute / 60), minute % 60]
        .map((n) => String(n).padStart(2, '0'))
        .join(':')
      if (walking) walk(dt)
      camera.aspect = canvas.clientWidth / Math.max(canvas.clientHeight, 1)
      if (!walking)
        camera.fov = T.MathUtils.clamp(
          T.MathUtils.radToDeg(2 * Math.atan(0.425 / camera.aspect)),
          55,
          98,
        )
      camera.updateProjectionMatrix()
      const lite = evolve.level === 2
      const ratio = lite
        ? 0.65
        : evolve.level === 1
          ? 0.9
          : Math.min(devicePixelRatio, 1.6)
      const far = island.lod(
        walking || sculptor.active
          ? 0
          : camera.position.distanceTo(orbit.target),
        seconds,
        lite,
      )
      if (probe) marker.position.copy(probe.advance(dt))
      if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
      updateSky(settings.hour, seconds, evolve.level !== 0)
      const p = camera.position
      el('survey').textContent = walking
        ? 'X ' + p.x.toFixed(1) + '   Z ' + p.z.toFixed(1)
        : '樹木 ' + island.trees + '　岩 ' + island.rocks
      renderer.info.reset()
      if (sculptor.active) sculptor.updateCamera()
      renderer.render(scene, sculptor.active ? sculptor.cam : camera)
      if (reading) {
        qualityLabel()
        const { calls, triangles } = renderer.info.render
        perf.textContent =
          reading.fps.toFixed(1) +
          ' FPS · ' +
          reading.ms.toFixed(1) +
          (measurement ? ' ms · ' : ' ms (単発) · ') +
          calls +
          ' calls · ' +
          (triangles / 1000).toFixed(1) +
          'k △ · ' +
          (far ? '遠景' : '近景')
      }
    },
  }
}
