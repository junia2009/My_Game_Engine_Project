import * as T from 'three'
import { decodeGame, Match } from './rules'
const el = (id: string) => document.getElementById(id)!
const game = decodeGame(JSON.parse(el('project').textContent!))
document.title = document.querySelector('h1')!.textContent = game.title
const canvas = document.querySelector('canvas')!
const go = el('go') as HTMLButtonElement,
  pause = el('pause') as HTMLButtonElement
let audio: AudioContext | undefined
function note(f: number, delay = 0) {
  if (!audio || audio.state !== 'running') return
  const start = audio.currentTime + delay
  const osc = audio.createOscillator(),
    gain = audio.createGain()
  osc.frequency.value = f
  gain.gain.setValueAtTime(0.045, start)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22)
  osc.connect(gain)
  gain.connect(audio.destination)
  osc.start(start)
  osc.stop(start + 0.24)
}
const sound = el('sound') as HTMLButtonElement
sound.onclick = async () => {
  try {
    audio ??= new AudioContext()
    if (sound.getAttribute('aria-pressed') === 'true') {
      await audio.suspend()
    } else {
      await audio.resume()
      note(660)
    }
    const on = audio.state === 'running'
    sound.setAttribute('aria-pressed', String(on))
    sound.textContent = on ? '音 ON' : '音 OFF'
  } catch {
    sound.disabled = true
    sound.textContent = '音なし'
  }
}
let match = new Match(game)
let remaining = match.total,
  health = game.hp
let playing = false,
  paused = false,
  last = 0,
  held = 0,
  delay = 0,
  age = 0
let renderer: T.WebGLRenderer
try {
  renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
} catch (err) {
  el('message').textContent = 'WebGL 2 が必要です'
  go.hidden = true
  throw err
}
const scene = new T.Scene()
const camera = new T.OrthographicCamera(-4.96, 4.96, 4.96, -4.96, 0.1, 70)
camera.position.set(0, 19, 7)
camera.lookAt(0, 0, 0)
const light = new T.DirectionalLight(0xd4edff, 2.6)
light.position.set(-3, 8, 4)
const rim = new T.DirectionalLight(0x62cbff, 2.1)
rim.position.set(0, 2, -4)
scene.add(light, rim, new T.HemisphereLight(0xe1efff, 0x184282, 1.1))
const cube = new T.BoxGeometry(1, 1, 1)
const x = (i: number) => (i % 9) - 4,
  z = (i: number) => Math.floor(i / 9) - 4
const matrix = new T.Matrix4()
function blocks(
  ids: number[],
  y: number,
  size: number,
  h: number,
  color: number,
  lit = true,
) {
  const mesh = new T.InstancedMesh(
    cube,
    lit
      ? new T.MeshStandardMaterial({ color, metalness: 0.28, roughness: 0.48 })
      : new T.MeshBasicMaterial({ color }),
    ids.length,
  )
  ids.forEach((i, n) =>
    mesh.setMatrixAt(
      n,
      matrix.makeScale(size, h, size).setPosition(x(i), y, z(i)),
    ),
  )
  scene.add(mesh)
}
const cells = Array.from({ length: 81 }, (_, i) => i)
const walls = cells.filter((i) => game.map[i] === '#')
blocks(cells, -0.16, 0.975, 0.25, 0x132d48)
blocks(walls, 0.25, 0.93, 0.61, 0x425e93)
blocks(walls, 0.56, 0.9, 0.025, 0x7295d7, false)
blocks(walls, 0.58, 0.84, 0.03, 0x253459)
function piece(
  parent: T.Object3D,
  geo: T.BufferGeometry,
  color: number,
  y: number,
  glow = 0,
) {
  const m = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: glow,
      metalness: 0.33,
      roughness: 0.2,
    }),
  )
  m.position.y = y
  parent.add(m)
  return m
}
const ring = new T.TorusGeometry(0.38, 0.022, 6, 32)
function drone(enemy: boolean) {
  const group = new T.Group(),
    accent = enemy ? 0xff3555 : 0x19fff3
  piece(group, ring, accent, 0.08, 0.95).rotation.x = Math.PI / 2
  piece(
    group,
    new T.IcosahedronGeometry(0.32, 1),
    enemy ? 0x821630 : 0x087f9c,
    0.36,
    0.28,
  )
  piece(group, new T.SphereGeometry(0.16, 16, 12), accent, 0.59, 1.2)
  for (const sign of [-1, 1]) {
    const wing = piece(group, cube, enemy ? 0xff304c : 0xc6fcff, 0.36, 0.45)
    wing.scale.set(0.11, 0.16, 0.44)
    wing.position.x = 0.33 * sign
    wing.rotation.y = sign * 0.43
  }
  scene.add(group)
  return group
}
const hero = drone(false),
  bots = match.enemies.map(() => drone(true))
const loot = new Map<number, T.Group>()
for (const i of match.crystals) {
  const group = new T.Group()
  piece(group, ring, 0xffab28, 0.04, 0.8).rotation.x = Math.PI / 2
  piece(group, new T.OctahedronGeometry(0.28), 0xffc029, 0.41, 0.65).scale.y =
    1.55
  group.position.set(x(i), 0, z(i))
  loot.set(i, group)
  scene.add(group)
}
function snap() {
  ;[hero, ...bots].forEach((obj, i) => {
    const index = i ? match.enemies[i - 1] : match.pos
    obj.position.set(x(index), 0, z(index))
  })
}
snap()
const size = () => {
  const w = Math.min(
    1200,
    Math.max(
      16,
      Math.round(canvas.parentElement!.clientWidth * devicePixelRatio),
    ),
  )
  renderer.setSize(w, w, false)
}
size()
new ResizeObserver(size).observe(canvas.parentElement!)
function hud() {
  el('score').textContent = String(match.score).padStart(5, '0') + ' PT'
  el('count').textContent =
    '◆ ' + (match.total - match.crystals.size) + ' / ' + match.total
  el('hp').textContent = 'HP ' + match.hp
  el('time').textContent = Math.ceil(match.time / 1000) + ' s'
  el('state').textContent = [
    match.progress,
    match.freeze > 0 ? '敵停止中' : match.shield > 0 ? '無敵時間' : '',
  ]
    .filter(Boolean)
    .join(' ')
}
function cover(title: string, hint: string, label: string) {
  held = 0
  playing = false
  pause.disabled = true
  el('cover').hidden = false
  el('message').textContent = title
  el('hint').textContent = hint
  go.textContent = label
}
function stop() {
  if (!playing) return
  paused = true
  cover('PAUSE', '残り ' + Math.ceil(match.time / 1000) + ' 秒', '再開')
}
pause.onclick = stop
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop()
})
window.addEventListener('blur', stop)
go.onclick = () => {
  if (!paused) {
    match = new Match(game)
    snap()
    remaining = match.total
    health = game.hp
  }
  playing = true
  paused = false
  held = 0
  last = performance.now()
  el('cover').hidden = true
  pause.disabled = false
}
const directions: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -9,
  ArrowDown: 9,
  KeyA: -1,
  KeyD: 1,
  KeyW: -9,
  KeyS: 9,
}
function press(step: number) {
  if (!playing) return
  held = step
  delay = 205
  match.move(step)
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    stop()
    return
  }
  const step = directions[e.code]
  if (!step) return
  e.preventDefault()
  if (!e.repeat) press(step)
})
window.addEventListener('keyup', (e) => {
  if (directions[e.code] === held) held = 0
})
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-step]')) {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId)
    press(Number(b.dataset.step))
  }
  b.onlostpointercapture = () => {
    if (held === Number(b.dataset.step)) held = 0
  }
}
let swipe: { x: number; y: number } | undefined
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId)
  swipe = { x: e.clientX, y: e.clientY }
}
canvas.onpointermove = (e) => {
  if (!swipe || !playing) return
  const dx = e.clientX - swipe.x,
    dy = e.clientY - swipe.y
  if (
    Math.max(Math.abs(dx), Math.abs(dy)) < Math.max(20, canvas.clientWidth / 12)
  )
    return
  match.move(Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 9 * Math.sign(dy))
  swipe = { x: e.clientX, y: e.clientY }
}
canvas.onlostpointercapture = () => {
  swipe = undefined
}
function frame(now: number) {
  const elapsed = Math.min(250, Math.max(0, now - last))
  last = now
  if (playing) {
    age += elapsed * 0.001
    match.tick(elapsed)
    if (held && (delay -= elapsed) <= 0) {
      match.move(held)
      delay = 140
    }
    if (remaining !== match.crystals.size) {
      remaining = match.crystals.size
      note(660)
      note(990, 0.08)
    }
    if (health !== match.hp) {
      health = match.hp
      note(165)
    }
    if (match.result !== 'playing') {
      if (match.result === 'win') {
        note(880, 0.2)
        note(1320, 0.32)
      } else note(110, 0.15)
      paused = false
      cover(
        match.result === 'win' ? 'CLEAR' : 'GAME OVER',
        match.score + ' PT　・　' + match.steps + ' 歩',
        'もう一度',
      )
    }
  }
  const blend = 1 - Math.exp(-elapsed * 0.025)
  function move(o: T.Group, i: number) {
    o.position.x += (x(i) - o.position.x) * blend
    o.position.z += (z(i) - o.position.z) * blend
    o.position.y = 0.055 * Math.sin(age * 4 + i)
  }
  move(hero, match.pos)
  hero.visible = match.shield <= 0 || Math.sin(age * 30) > -0.4
  bots.forEach((bot, i) => {
    move(bot, match.enemies[i])
    bot.rotation.y = match.freeze ? 0 : age * 1.7
  })
  for (const [i, g] of loot) {
    g.visible = match.crystals.has(i)
    g.rotation.y = age * 2 + i
  }
  hud()
  renderer.render(scene, camera)
  requestAnimationFrame(frame)
}
cover('READY', game.brief, 'スタート')
requestAnimationFrame(frame)
