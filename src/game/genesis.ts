import { Adventure, surface, type Place } from './adventure'
import { Trail, type Barrier } from '../evolve'
import {
  seaLevel,
  type IslandConfig,
  type Placement,
  type buildIsland,
} from '../island'
import { type Game, Match } from './rules'

export function layout(game: Game) {
  const places: Placement[] = []
  ;[...game.map].forEach((c, i) => {
    if (c !== '.')
      places.push({
        kind: c as Placement['kind'],
        x: ((i % 9) - 4) * 1.5,
        z: (Math.floor(i / 9) - 4) * 1.5,
      })
  })
  return places
}

export function interpret(raw: string) {
  const text = raw.normalize('NFKC')
  const change: Partial<IslandConfig> = {}
  const seed = text.match(/シード\s*([0-9]{1,6})(?!\d)/)
  if (seed) change.seed = Number(seed[1])
  const hour = text.match(/(?:^|\D)([01]?\d|2[0-3])時/)
  if (hour) change.hour = Number(hour[1])
  else if (/夕焼け|夕方|日没/.test(text)) change.hour = 17.5
  else if (/朝日|早朝|朝/.test(text)) change.hour = 6.5
  else if (/夜|星空/.test(text)) change.hour = 22
  else if (/昼|正午/.test(text)) change.hour = 12
  if (/平ら|平地|平坦/.test(text)) change.relief = 0
  else if (/低い山|山を低く|なだらか/.test(text)) change.relief = 4
  else if (/高い山|山を高く|険しい/.test(text)) change.relief = 16
  return change
}

type Terrain = Pick<ReturnType<typeof buildIsland>, 'height' | 'barriers'>
export function course(land: Terrain, actors: Placement[]) {
  const blocks: Barrier[] = actors
    .filter((a) => a.kind === '#')
    .map(({ x, z }) => {
      const h = land.height(x, z)
      return { x, z, r: 0.58, bottom: h - 0.4, top: h + 1.6, kind: 'object' }
    })
  return new Trail(land.height, seaLevel + 0.12, [...land.barriers, ...blocks])
}
export function checkIsland(
  raw: Terrain,
  actors: Placement[],
  game: Game,
  places: Place[] = [],
) {
  const land = surface(raw, places)
  const targets = places.filter((p) =>
    ['npc', 'fruit', 'zone'].includes(p.kind),
  )
  if (
    places.reduce((sum, p) => sum + (p.kind === 'npc' ? p.count : 0), 0) >
    places.filter((p) => p.kind === 'fruit').length
  )
    return '依頼に必要な星の実を追加してください'
  if (
    places.some((p) => p.kind === 'npc' && p.role === 'keeper') &&
    !places.some((p) => p.kind === 'npc' && p.role === 'merchant')
  )
    return '灯火の依頼には店主のNPCを配置してください'
  const player = actors.find((a) => a.kind === 'P')
  const gems = actors.filter((a) => a.kind === 'C')
  if (!player || !gems.length) return '自機と結晶が必要です'
  if (
    !game.rules.some(
      (r) => r.yes === 'win' || (r.when !== 'always' && r.no === 'win'),
    )
  )
    return 'CREATEでクリア条件を設定してください'
  const trail = course(land, actors)
  if (
    actors.some(
      (a) => a.kind !== '#' && !trail.clear(a.x, a.z, land.height(a.x, a.z)),
    )
  )
    return '水中か障害物に重なる配置があります'
  // Walk the same half-unit lattice used by the placement tool, with real slope checks.
  const key = (x: number, z: number) => x * 512 + z * 2
  const queue = [{ x: player.x, z: player.z }],
    seen = new Set([key(player.x, player.z)])
  const remaining = new Set([...gems, ...targets].map((g) => key(g.x, g.z)))
  for (const { x, z } of queue) {
    remaining.delete(key(x, z))
    if (!remaining.size) return ''
    for (const [dx, dz] of [
      [0.5, 0],
      [-0.5, 0],
      [0, 0.5],
      [0, -0.5],
    ]) {
      const id = key(x + dx, z + dz)
      if (seen.has(id)) continue
      const p = trail.move(x, z, dx, dz)
      if (Math.abs(x + dx - p.x) + Math.abs(z + dz - p.z) < 0.001) {
        seen.add(id)
        queue.push({ x: x + dx, z: z + dz })
      }
    }
  }
  return '到達できない結晶・NPC・星の実・エリアがあります。壁や家を確認してください'
}
export class Flight {
  state: Match
  adventure: Adventure
  land: Terrain
  player: Placement
  bots: Placement[]
  gems: Placement[]
  trail: Trail
  distance = 0
  travel = 0
  altitude = 0
  vertical = 0
  private home: Placement[]
  patrol = 0
  chasing: boolean[]
  jump() {
    if (
      this.state.result === 'playing' &&
      this.altitude === 0 &&
      this.vertical === 0
    )
      this.vertical = 8
  }
  constructor(
    raw: Terrain,
    actors: Placement[],
    game: Game,
    places: Place[] = [],
    hour = 16.5,
  ) {
    this.land = surface(raw, places)
    this.player = { ...actors.find((a) => a.kind === 'P')! }
    this.bots = actors.filter((a) => a.kind === 'E').map((a) => ({ ...a }))
    this.gems = actors.filter((a) => a.kind === 'C')
    this.home = this.bots.map((b) => ({ ...b }))
    this.chasing = this.bots.map(() => false)
    this.trail = course(this.land, actors)
    this.state = new Match(game)
    this.state.crystals = new Set(this.gems.map((_, i) => i))
    this.state.total = this.gems.length
    this.adventure = new Adventure(places, this.state)
    this.adventure.hourAtStart = hour
    this.adventure.update(0, this.player.x, this.player.z)
  }
  advance(dt: number, dx: number, dz: number) {
    const s = this.state,
      p = this.player
    if (s.result !== 'playing') return
    s.tick(dt * 1000, false)
    if (s.result !== 'playing') return
    const step = (dt * 5.8) / Math.max(1, Math.hypot(dx, dz))
    const next = this.trail.move(p.x, p.z, dx * step, dz * step)
    const stride = Math.hypot(next.x - p.x, next.z - p.z)
    this.distance += stride
    this.travel += stride
    if (this.vertical || this.altitude) {
      this.vertical -= 21 * dt
      this.altitude = Math.max(0, this.altitude + this.vertical * dt)
      if (!this.altitude) this.vertical = 0
    }
    p.x = next.x
    p.z = next.z
    this.adventure.update(dt, p.x, p.z)
    this.gems.forEach((g, i) => {
      if (Math.hypot(g.x - p.x, g.z - p.z) < 0.78) s.collect(i)
    })
    while (this.distance >= 1.5) {
      this.distance -= 1.5
      s.stride()
    }
    if (!s.freeze) this.patrol += dt
    this.bots.forEach((b, i) => {
      const d = Math.hypot(p.x - b.x, p.z - b.z)
      this.chasing[i] = d < (this.chasing[i] ? 13 : 8)
      const home = this.home[i]
      const angle = this.patrol * 0.65 + i
      let x = this.chasing[i] ? p.x : home.x + Math.cos(angle) * 1.8
      let z = this.chasing[i] ? p.z : home.z + Math.sin(angle) * 1.8
      // Break contact while the player is shielded so the pilot stays visible.
      if (s.shield > 0 && d < 2.2) {
        const bearing = d < 0.01 ? angle : Math.atan2(b.z - p.z, b.x - p.x)
        x = p.x + 2.2 * Math.cos(bearing)
        z = p.z + 2.2 * Math.sin(bearing)
      } else if (s.shield > 0 && this.chasing[i]) {
        x = b.x
        z = b.z
      }
      const t = s.freeze
        ? 0
        : Math.min(
            1,
            (dt * 1450) /
              s.game.speed /
              Math.max(0.001, Math.hypot(x - b.x, z - b.z)),
          )
      b.x += (x - b.x) * t
      b.z += (z - b.z) * t
      if (this.altitude < 0.88 && Math.hypot(p.x - b.x, p.z - b.z) < 0.82)
        s.hit()
    })
  }
}
