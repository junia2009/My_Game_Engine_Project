import { structure } from './buildings'
import { explorer, climate } from './life'
import * as T from 'three'
import { buildIsland, type IslandConfig, type Placement } from '../island'
import { skyAndSea } from '../sky'
import { type Game } from './rules'
import { Flight } from './genesis'
import { token } from './actors'

const el = (id: string) => document.getElementById(id)!
const { game, world } = JSON.parse(el('project').textContent!) as {
  game: Game
  world: IslandConfig & { actors: Placement[] }
}
const title = document.querySelector('h1')!
document.title = title.textContent = game.title
el('mission').textContent = game.brief
const canvas = document.querySelector('canvas')!
const context = canvas.getContext('webgl2', { antialias: true })
if (!context) {
  el('mission').textContent =
    'WebGL 2 が必要です。対応ブラウザで開き直してください。'
  el('start').hidden = true
  throw new Error('WebGL 2 unavailable')
}
const renderer = new T.WebGLRenderer({ canvas, context })
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(55, 1, 0.08, 600)
const sky = skyAndSea(scene)
const land = buildIsland(world)
scene.add(land.group)
let flight = new Flight(land, world.actors, game, world.places)
const landmarks = (world.places ?? []).map((p) => {
  const object = structure(
    p,
    ['npc', 'fruit', 'zone'].includes(p.kind)
      ? flight.land.height
      : land.height,
  )
  scene.add(object)
  return { object, p }
})
const talk = el('talk') as HTMLButtonElement,
  clock = el('useClock') as HTMLButtonElement
el('bag').hidden = !landmarks.some(({ p }) =>
  ['npc', 'zone', 'fruit'].includes(p.kind),
)
talk.onclick = () => {
  if (playing) flight.adventure.talk()
}
clock.onclick = () => {
  if (playing) flight.adventure.use()
}
const robot = explorer()
const rain = climate(scene)
const icons = new Map<T.Group, HTMLElement>()
function add(a: Placement) {
  const m = a.kind === 'P' ? robot.body : token(a.kind)
  scene.add(m)
  m.position.set(a.x, flight.land.height(a.x, a.z), a.z)
  if (a.kind !== '#') {
    const dot = document.createElement('i')
    dot.style.background =
      a.kind === 'P' ? '#52fff8' : a.kind === 'C' ? '#ffce3a' : '#ff435d'
    if (a.kind === 'P') dot.style.zIndex = '1'
    el('radar').append(dot)
    icons.set(m, dot)
  }
  return m
}
const hero = add(flight.player),
  bots = flight.bots.map(add),
  gems = flight.gems.map(add)
world.actors.filter((a) => a.kind === '#').forEach(add)
function size() {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(
    Math.min(1.3, devicePixelRatio, 1000 / Math.max(innerWidth, innerHeight)),
  )
  renderer.setSize(innerWidth, innerHeight, false)
}
size()
window.addEventListener('resize', size)
const keys = new Set<string>()
const directions: Record<string, string> = {
  ArrowLeft: 'a',
  ArrowRight: 'd',
  ArrowDown: 's',
  ArrowUp: 'w',
}
const modal = el('modal'),
  start = el('start')
let playing = false,
  paused = false,
  last = performance.now(),
  age = 0
function stop() {
  if (!playing) return
  playing = false
  paused = true
  keys.clear()
  modal.hidden = false
  title.textContent = 'PAUSE'
  start.textContent = '再開'
}
el('pause').onclick = stop
el('jump').onclick = () => {
  if (playing) flight.jump()
}
let closeView = false
el('view').onclick = () => {
  closeView = !closeView
  el('view').textContent = closeView ? '俯瞰へ' : '近くへ'
}
window.addEventListener('blur', stop)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop()
})
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') stop()
  if (!playing) return
  if (e.code === 'KeyE' && !e.repeat) flight.adventure.talk()
  if (e.code === 'KeyQ' && !e.repeat) flight.adventure.use()
  if (e.code === 'Space') {
    e.preventDefault()
    if (!e.repeat) flight.jump()
    return
  }
  const key = directions[e.key] ?? e.key.toLowerCase()
  if (['w', 'a', 's', 'd'].includes(key)) {
    keys.add(key)
    e.preventDefault()
  }
})
window.addEventListener('keyup', (e) =>
  keys.delete(directions[e.key] ?? e.key.toLowerCase()),
)
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-key]')) {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId)
    keys.add(b.dataset.key!)
  }
  b.onlostpointercapture = () => keys.delete(b.dataset.key!)
}
start.onclick = () => {
  if (!paused) flight = new Flight(land, world.actors, game, world.places)
  paused = false
  playing = true
  modal.hidden = true
  keys.clear()
  last = performance.now()
}
function frame(now: number) {
  const dt = Math.min(0.2, Math.max(0, (now - last) / 1000))
  last = now
  const s = flight.state
  const before = flight.travel
  if (playing) {
    age += dt
    const dx = Number(keys.has('d')) - Number(keys.has('a')),
      dz = Number(keys.has('s')) - Number(keys.has('w'))
    if (dx || dz) hero.rotation.y = Math.atan2(dx, dz)
    for (let left = dt; left > 0; left -= 1 / 60)
      flight.advance(Math.min(left, 1 / 60), dx, dz)
    if (s.result !== 'playing') {
      playing = false
      keys.clear()
      title.textContent = s.result === 'win' ? 'CLEAR' : 'GAME OVER'
      modal.hidden = false
      start.textContent = 'もう一度'
      el('mission').textContent = game.title + '　・　' + s.score + ' PT'
    }
  }
  const a = flight.adventure
  if (!el('bag').hidden) {
    const n = a.near
    talk.hidden = !n
    if (n)
      talk.textContent =
        (a.accepted.has(n) && !a.done.has(n) && a.fruit >= n.count
          ? '届ける　'
          : '話す　') + n.name
    clock.disabled = !a.clocks
    clock.textContent = '砂時計 ×' + a.clocks + ' ＋10秒'
    el('stock').textContent = '星の実 ×' + a.fruit + '　達成 ' + a.done.size
    el('story').textContent =
      a.message || a.objective || (n ? '「話す」で会話' : '')
  }
  for (const { object, p } of landmarks) {
    if (p.kind === 'npc') {
      object.position.x = a.position(p)
      object.position.y = flight.land.height(object.position.x, p.z)
    }
    if (p.kind === 'fruit' || p.kind === 'zone')
      object.visible = !a.taken.has(p)
    if (p.kind === 'fruit') object.rotation.y = age * 2
  }
  const p = flight.player,
    h = flight.land.height(p.x, p.z)
  hero.position.set(p.x, h + flight.altitude, p.z)
  robot.pose(age, flight.travel, flight.travel > before, flight.altitude > 0)
  rain(age, p.x, h, p.z)
  robot.light.emissiveIntensity = s.shield > 0 ? 2.2 + Math.sin(30 * age) : 1.4
  bots.forEach((m, i) => {
    const b = flight.bots[i]
    m.position.set(b.x, flight.land.height(b.x, b.z) + 0.65, b.z)
    m.rotation.y = Math.atan2(p.x - b.x, p.z - b.z)
    icons.get(m)!.style.background = flight.chasing[i] ? '#ff435d' : '#ffad60'
  })
  gems.forEach((m, i) => {
    m.visible = s.crystals.has(i)
    m.rotation.y = age * 2
  })
  for (const [m, dot] of icons) {
    dot.hidden = !m.visible
    dot.style.left = 50 + m.position.x * 1.22 + '%'
    dot.style.top = 50 + m.position.z * 1.22 + '%'
  }
  el('hud').textContent =
    s.score +
    ' PT　◆ ' +
    (s.total - s.crystals.size) +
    '/' +
    s.total +
    '　HP ' +
    s.hp +
    '　' +
    Math.ceil(s.time / 1000) +
    's' +
    (s.freeze ? ' ❄' : '') +
    ' ' +
    s.progress
  const zoom = (camera.aspect < 0.85 ? 1.35 : 1) * (closeView ? 0.61 : 1)
  camera.position.set(
    p.x,
    h + (closeView ? 7 : 10) * zoom + flight.altitude * 0.4,
    p.z + 7.4 * zoom,
  )
  camera.lookAt(p.x, h, p.z - 1.15)
  land.lod(0, age, true)
  sky((world.hour + age * 0.22) % 24, age, true)
  renderer.render(scene, camera)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
