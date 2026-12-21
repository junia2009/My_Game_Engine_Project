import type { Match } from './rules'
import type { Barrier } from '../evolve'
import type { Placement } from '../island'
export const kinds = {
  house: '家',
  road: '道',
  bridge: '橋',
  stairs: '階段',
  npc: 'NPC',
  fruit: '星の実',
  zone: 'エリア',
}
export type Kind = keyof typeof kinds
export type Place = {
  kind: Kind
  x: number
  z: number
  turn: number
  name: string
  line: string
  schedule?: 'day' | 'night' | 'always'
  role?: 'resident' | 'merchant' | 'keeper'
  walk: boolean
  count: number
  reward: number
}
export const make = (kind: Kind, x: number, z: number): Place => ({
  kind,
  x,
  z,
  turn: 0,
  name: 'ミナ',
  line:
    kind === 'zone'
      ? '星灯りの村に到着！'
      : '灯りをともす星の実を届けてくれる？',
  walk: false,
  count: 1,
  reward: 1,
})
export function readPlaces(input: unknown): Place[] {
  if (!Array.isArray(input) || input.length > 48)
    throw Error('配置数が不正です')
  return input.map(
    ({ kind, x, z, turn, name, line, walk, count, reward, role, schedule }) => {
      if (
        (role !== undefined &&
          !['resident', 'merchant', 'keeper'].includes(role)) ||
        (schedule !== undefined &&
          !['always', 'day', 'night'].includes(schedule)) ||
        (role === 'keeper' && !count) ||
        typeof kind !== 'string' ||
        !Object.hasOwn(kinds, kind) ||
        ![x, z].every(
          (v) => typeof v === 'number' && Number.isInteger(v * 2),
        ) ||
        Math.hypot(x, z) > 38 ||
        ![0, 1, 2, 3].includes(turn) ||
        typeof name !== 'string' ||
        !name.trim() ||
        name.length > 16 ||
        typeof line !== 'string' ||
        line.length > 72 ||
        typeof walk !== 'boolean' ||
        !Number.isInteger(count) ||
        count < 0 ||
        count > 9 ||
        ![1, 2, 3].includes(reward)
      )
        throw Error('冒険の設定が不正です')
      return {
        kind: kind as Kind, x, z, turn, name, line, walk, count, reward,
        ...(role !== undefined && { role }),
        ...(schedule !== undefined && { schedule }),
      }
    },
  )
}
export const village: Place[] = [
  { ...make('npc', -1.5, 0), role: 'keeper' },
  make('fruit', 0, -3),
  make('zone', 0, -1.5),
  make('house', -4, -3),
  make('house', 4, -3),
  make('house', 4, 3),
  make('road', 0, -1.5),
  make('bridge', 0, -5),
  make('stairs', -4, 3),
  {
    ...make('npc', 2, 1),
    name: 'ルカ',
    role: 'merchant',
    schedule: 'day',
    line: '村の灯火を売っているよ。砂時計の買い取りも任せて。',
    walk: true,
    count: 0,
  },
]
export const villageActors: Placement[] = [
  { kind: 'P', x: 0, z: 0 },
  { kind: 'C', x: 0, z: -8.5 },
  { kind: 'C', x: 6, z: 0 },
  { kind: 'C', x: -6, z: 0 },
]
type Height = (x: number, z: number) => number
export function deck(p: Place, ground: Height) {
  const length = p.kind === 'bridge' ? 6 : 3
  const axis = p.turn % 2 ? 1 : 0,
    sign = p.turn < 2 ? 1 : -1
  const at = (t: number) =>
    ground(p.x + axis * sign * t, p.z + (1 - axis) * sign * t)
  const low = at(-length / 2),
    high = at(length / 2)
  const height = (t: number) => {
    if (p.kind === 'road') return at(t) + 0.035
    const u = Math.min(1, Math.max(0, t / length + 0.5))
    const rise =
      p.kind === 'stairs'
        ? 1.9 * Math.min(u, 1 - u)
        : Math.sin(Math.PI * u) * 0.35
    return (
      Math.max(at(t), low + (high - low) * u + rise) +
      0.03 * Math.sin(Math.PI * u)
    )
  }
  return { p, length, height, axis, sign }
}
export function surface(
  land: { height: Height; barriers: Barrier[] },
  places: Place[],
) {
  const paths = places
    .filter((p) => ['bridge', 'stairs'].includes(p.kind))
    .map((p) => deck(p, land.height))
  const barriers = [...land.barriers]
  for (const p of places)
    if (p.kind === 'house') {
      const h = land.height(p.x, p.z)
      barriers.push({
        x: p.x,
        z: p.z,
        kind: 'object',
        bottom: h - 1,
        top: h + 3.6,
        r: 1.4,
      })
    }
  const height = (x: number, z: number) => {
    let h = land.height(x, z)
    for (const { p, length, height, axis, sign } of paths) {
      const t = (axis ? x - p.x : z - p.z) * sign
      if (Math.abs(t) <= length / 2 && Math.abs(axis ? z - p.z : x - p.x) <= 1)
        h = Math.max(h, height(t))
    }
    return h
  }
  return { height, barriers }
}
export class Adventure {
  coins = 10
  lamps = 0
  offset = 0
  hourAtStart = 0
  friends = new Map<Place, number>()
  lit = new Set<Place>()
  get hour() {
    return (this.hourAtStart + this.age * 0.22 + this.offset) % 24
  }
  awake(p: Place) {
    const day = this.hour >= 6 && this.hour < 20
    return p.schedule === 'day' ? day : p.schedule === 'night' ? !day : true
  }
  wait(p: Place) {
    if (p !== this.near || this.awake(p)) return
    this.offset +=
      ((24 + (p.schedule === 'day' ? 6 : 20) - this.hour) % 24) + 0.001
  }
  greet(p: Place) {
    if (p !== this.near || !this.awake(p) || this.friends.has(p)) return
    this.friends.set(p, 1)
    this.say(p.name + '「声をかけてくれて嬉しいな！」')
  }
  price(p: Place) {
    return this.friends.has(p) ? 8 : 10
  }
  trade(p: Place, good: 'lamp' | 'clock' | 'sell') {
    if (
      this.state.result !== 'playing' ||
      p !== this.near ||
      p.role !== 'merchant' ||
      !this.awake(p)
    )
      return
    if (good === 'sell') {
      if (!this.clocks) return this.say('売れる砂時計がありません')
      this.clocks--
      this.coins += 5
      return this.say('砂時計を売却　＋5 G')
    }
    const cost = good === 'lamp' ? this.price(p) : 12
    const reserved =
      Math.max(
        0,
        [...this.done].filter((n) => n.role === 'keeper' && !this.lit.has(n))
          .length - this.lamps,
      ) * 10
    if (good === 'clock' && reserved && this.coins - cost < reserved)
      return this.say('依頼の灯火を先に買おう')
    if (this.coins < cost) return this.say('コインが足りません')
    this.coins -= cost
    if (good === 'lamp') this.lamps++
    else this.clocks++
    this.say((good === 'lamp' ? '灯火' : '砂時計') + 'を購入しました')
  }
  fruit = 0
  clocks = 0
  message = ''
  ttl = 0
  taken = new Set<Place>()
  accepted = new Set<Place>()
  done = new Set<Place>()
  near?: Place
  private playerX = 0
  private playerZ = 0
  age = 0
  constructor(
    readonly places: Place[],
    readonly state: Match,
  ) {}
  position(p: Place) {
    return (
      p.x +
      (p.kind === 'npc' && p.walk && this.awake(p)
        ? 0.55 * Math.sin(this.age * 1.5)
        : 0)
    )
  }
  private say(line: string) {
    this.message = line
    this.ttl = 4
  }
  update(dt: number, x: number, z: number) {
    if (this.state.result !== 'playing') return
    this.age += dt
    if ((this.ttl -= dt) <= 0) this.message = ''
    this.playerX = x
    this.playerZ = z
    this.near = undefined
    let closest = 2.1
    for (const p of this.places) {
      const d = Math.hypot(this.position(p) - x, p.z - z)
      if (p.kind === 'npc' && d < closest) {
        this.near = p
        closest = d
      }
      if (this.taken.has(p)) continue
      if (p.kind === 'fruit' && d < 0.86) {
        this.taken.add(p)
        this.fruit++
        this.say('星の実を入手！　所持 ' + this.fruit + ' 個')
      }
      if (p.kind === 'zone' && d < 1) {
        this.taken.add(p)
        this.say(p.line)
        this.state.score += 100 * p.reward
      }
    }
  }
  talk() {
    const p = this.near
    if (!p || this.state.result !== 'playing') return
    if (!this.awake(p)) return this.say(p.name + 'は休憩中です')
    const who = p.name + '「'
    if (p.role === 'keeper' && this.done.has(p) && !this.lit.has(p)) {
      if (!this.lamps) return this.say(who + '店で灯火を買って届けてね」')
      this.lamps--
      this.lit.add(p)
      this.friends.set(p, (this.friends.get(p) ?? 0) + 1)
      this.state.score += 500
      return this.say('村に明かりが戻った！ ＋500 PT')
    }
    if (!p.count) return this.say(who + p.line + '」')
    if (this.done.has(p))
      return this.say(who + 'ありがとう！ もう届けてもらったよ」')
    if (!this.accepted.has(p)) {
      this.accepted.add(p)
      return this.say(
        who +
          p.line +
          '」 星の実 ' +
          p.count +
          ' 個で砂時計 ' +
          p.reward +
          ' 個',
      )
    }
    if (this.fruit < p.count)
      return this.say(who + 'あと' + (p.count - this.fruit) + '個、お願い！」')
    this.fruit -= p.count
    this.done.add(p)
    this.coins += 15
    this.friends.set(p, (this.friends.get(p) ?? 0) + 1)
    this.clocks += p.reward
    this.say('納品完了！ ＋15 G　砂時計 ×' + p.reward + ' を入手')
  }
  use() {
    if (this.state.result !== 'playing' || !this.clocks) return
    this.clocks--
    this.state.time += 10000
    this.say('砂時計を使用　＋10秒')
  }
  // The fixed camera faces -Z. Point towards the target, not along a route.
  private hint(target: Place, action: string) {
    if (target === this.near) return (this.accepted.has(target) && !this.done.has(target) && this.fruit >= target.count ? '「届ける」' : '「話す」') + '→ ' + action
    const dx = this.position(target) - this.playerX
    const dz = target.z - this.playerZ
    const index = Math.round(Math.atan2(dz, dx) * 4 / Math.PI)
    return '→↘↓↙←↖↑↗'[(index + 8) % 8] + ' ' + action
  }
  get objective() {
    const keeper = [...this.done].find(
      (n) => n.role === 'keeper' && !this.lit.has(n),
    )
    if (keeper) {
      if (this.lamps) return this.hint(keeper, keeper.name + 'に灯火を渡す')
      const shop = this.places.find(n => n.kind === 'npc' && n.role === 'merchant')
      if (shop) return this.hint(shop, shop.name + (this.awake(shop) ? 'から灯火を買う' : 'の店で開店を待つ'))
      return '灯火を売る店主がいません'
    }
    const p = [...this.accepted].find(n => !this.done.has(n))
    if (p) {
      if (this.fruit >= p.count) return this.hint(p, p.name + 'に星の実を届ける')
      let nearest: Place | undefined
      let distance = Infinity
      for (const fruit of this.places) {
        if (fruit.kind !== 'fruit' || this.taken.has(fruit)) continue
        const d = Math.hypot(fruit.x - this.playerX, fruit.z - this.playerZ)
        if (d < distance) {
          nearest = fruit
          distance = d
        }
      }
      return nearest
        ? this.hint(nearest, '星の実を拾う　' + this.fruit + '/' + p.count)
        : '星の実が足りません'
    }
    if (this.lit.size) return '村の灯りが復活！ 残りの結晶を集めよう'
    const first = this.places.find(n => n.kind === 'npc' && n.role === 'keeper')
    return first ? this.hint(first, first.name + 'の依頼を受ける') : ''
  }
}
