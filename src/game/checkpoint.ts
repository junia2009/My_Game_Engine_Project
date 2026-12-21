import type { Flight } from './genesis'
import type { Place } from './adventure'

export function checkpoint(f: Flight, project: string) {
  const a = f.adventure,
    s = f.state
  const ids = (set: Set<Place>) => [...set].map((p) => a.places.indexOf(p))
  const { hp, level, time, score, steps, shield, freeze, clockFired } = s
  const { fruit, clocks, coins, lamps, age, offset } = a
  const { distance, travel, altitude, vertical, patrol, chasing } = f
  return JSON.stringify({
    version: 1,
    project,
    hp,
    level,
    time,
    score,
    steps,
    shield,
    freeze,
    clockFired,
    fruit,
    clocks,
    coins,
    lamps,
    age,
    offset,
    distance,
    travel,
    altitude,
    vertical,
    patrol,
    chasing,
    positions: [f.player, ...f.bots].map((p) => [p.x, p.z]),
    crystals: [...s.crystals],
    taken: ids(a.taken),
    accepted: ids(a.accepted),
    done: ids(a.done),
    lit: ids(a.lit),
    friends: [...a.friends].map(([p, val]) => [a.places.indexOf(p), val]),
  })
}
// Always hydrate a fresh simulation. Discard it entirely on validation failure.
export function resume(raw: string, project: string, create: () => Flight) {
  const data = JSON.parse(raw)
  const check = (valid: boolean) => {
    if (!valid) throw Error('セーブの内容が不正です')
  }
  check(data.version === 1 && data.project === project)
  const f = create(),
    a = f.adventure,
    s = f.state
  const number = (v: unknown, min = 0, max = 1e9, int = false) => {
    if (
      typeof v !== 'number' ||
      !Number.isFinite(v) ||
      v < min ||
      v > max ||
      (int && !Number.isInteger(v))
    )
      throw Error('範囲外')
    return v
  }
  const integer = (v: unknown, max = 1e8) => number(v, 0, max, true)
  const array = (v: unknown, max: number): unknown[] => {
    if (!Array.isArray(v) || v.length > max) throw Error('件数が不正です')
    return v
  }
  s.level = number(data.level, 1, 1e6, true)
  s.hp = number(data.hp, 1, s.maxHP, true)
  s.time = number(data.time, Number.MIN_VALUE)
  s.score = integer(data.score, 1e10)
  s.steps = integer(data.steps)
  s.shield = number(data.shield, 0, 1600)
  s.freeze = number(data.freeze, 0, 3000)
  check(typeof data.clockFired === 'boolean')
  s.clockFired = data.clockFired
  const crystals = array(data.crystals, f.gems.length)
  s.crystals = new Set(crystals.map((i) => integer(i, f.gems.length - 1)))
  check(s.crystals.size === crystals.length)
  f.distance = number(data.distance, 0, 1.5)
  f.travel = number(data.travel)
  f.altitude = number(data.altitude, 0, 2)
  f.vertical = number(data.vertical, -10, 8)
  f.patrol = number(data.patrol)
  const objects = [f.player, ...f.bots]
  const pos = array(data.positions, objects.length)
  check(pos.length === objects.length)
  objects.forEach((p, i) => {
    const pair = array(pos[i], 2)
    p.x = number(pair[0], -50, 50)
    p.z = number(pair[1], -50, 50)
  })
  check(
    f.trail.clear(
      f.player.x,
      f.player.z,
      f.land.height(f.player.x, f.player.z),
    ),
  )
  const chasing = array(data.chasing, f.bots.length)
  check(
    chasing.length === f.bots.length &&
      chasing.every((v) => typeof v === 'boolean'),
  )
  f.chasing = chasing.map(Boolean)
  a.age = number(data.age)
  a.offset = number(data.offset)
  a.fruit = integer(data.fruit, 48)
  a.clocks = integer(data.clocks)
  a.coins = integer(data.coins)
  a.lamps = integer(data.lamps)
  const place = (id: unknown) => a.places[integer(id, a.places.length - 1)]
  const set = (v: unknown, valid: (p: Place) => boolean) => {
    const list = array(v, a.places.length).map(place)
    check(list.every(valid) && new Set(list).size === list.length)
    return new Set(list)
  }
  a.taken = set(data.taken, (p) => p.kind === 'fruit' || p.kind === 'zone')
  a.accepted = set(data.accepted, (p) => p.kind === 'npc' && p.count > 0)
  a.done = set(data.done, (p) => a.accepted.has(p))
  a.lit = set(data.lit, (p) => a.done.has(p) && p.role === 'keeper')
  check(
    [...a.taken].filter((p) => p.kind === 'fruit').length ===
      a.fruit + [...a.done].reduce((n, p) => n + p.count, 0),
  )
  for (const row of array(data.friends, a.places.length)) {
    const pair = array(row, 2),
      p = place(pair[0])
    check(p.kind === 'npc' && !a.friends.has(p))
    a.friends.set(p, integer(pair[1], 3))
  }
  a.message = ''
  a.ttl = 0
  a.update(0, f.player.x, f.player.z)
  return f
}
