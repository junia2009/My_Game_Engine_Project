export const events = {
  crystal: '結晶を取った',
  hit: '敵に接触',
  clock: '残り10秒',
  step: '10歩進んだ',
  twenty: '20歩目に到達',
}
export const checks = {
  always: '常に成立',
  low: 'HPが1以下',
  late: '残り10秒以下',
  half: '半分以上回収',
  all: '全て回収',
}
export const actions = {
  none: '何もしない',
  points: '100点加算',
  bonus: '300点加算',
  damage: 'HP −1',
  heal: 'HP ＋1',
  level: 'レベルと最大HP ＋1、HP ＋1',
  time: '時間 ＋5秒',
  freeze: '敵を3秒停止',
  win: 'クリア',
  lose: 'ゲームオーバー',
}
export type Rule = {
  on: keyof typeof events
  when: keyof typeof checks
  yes: keyof typeof actions
  no: keyof typeof actions
}
export interface Game {
  title: string
  brief: string
  map: string
  hp: number
  seconds: number
  speed: number
  rules: Rule[]
}
export const tiles = {
  P: '自機',
  C: '結晶',
  E: '追跡機',
  '#': '壁',
  '.': '消去',
}
export const demo: Game = {
  title: 'LUMEN RUN',
  brief: '赤い追跡機をかわして、金色の結晶をすべて回収。',
  hp: 3,
  seconds: 60,
  speed: 650,
  map: [
    'C...E...C',
    '.##...##.',
    '....#....',
    '.#.C.C.#.',
    'C#..P..#C',
    '.#.....#.',
    '...###...',
    '.##...##.',
    'C...E...C',
  ].join(''),
  rules: [
    { on: 'crystal', when: 'late', yes: 'bonus', no: 'points' },
    { on: 'hit', when: 'always', yes: 'damage', no: 'none' },
    { on: 'clock', when: 'low', yes: 'freeze', no: 'none' },
    { on: 'crystal', when: 'all', yes: 'win', no: 'none' },
  ],
}
export function decodeGame(v: unknown): Game {
  const bad = () => {
    throw Error('ゲーム設定が不正です')
  }
  if (!v || typeof v !== 'object') return bad()
  const { title, brief, map, hp, seconds, speed, rules } = v as Game
  if (
    typeof brief !== 'string' ||
    brief.length > 100 ||
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 36 ||
    typeof map !== 'string' ||
    map.length !== 81 ||
    /[^PCE#.]/.test(map) ||
    map.split('P').length !== 2 ||
    map.split('E').length > 9 ||
    !Array.isArray(rules) ||
    rules.length > 12
  )
    return bad()
  for (const [n, a, b] of [
    [hp, 1, 9],
    [seconds, 15, 180],
    [speed, 300, 1500],
  ])
    if (!Number.isInteger(n) || n < a || n > b) return bad()
  return {
    title,
    brief,
    map,
    hp,
    seconds,
    speed,
    rules: rules.map((r) => {
      if (!r || typeof r !== 'object') return bad()
      const { on, when, yes, no } = r
      for (const [key, set] of [
        [on, events],
        [when, checks],
        [yes, actions],
        [no, actions],
      ] as const)
        if (typeof key !== 'string' || !Object.hasOwn(set, key)) return bad()
      return { on, when, yes, no }
    }),
  }
}
export function adjacent(i: number) {
  return [i - 9, i + 1, i + 9, i - 1].filter(
    (j) => j >= 0 && j < 81 && Math.abs((j % 9) - (i % 9)) <= 1,
  )
}
function distances(map: string, start: number) {
  const dist = new Array<number>(81).fill(Infinity),
    queue = [start]
  dist[start] = 0
  for (const i of queue)
    for (const j of adjacent(i)) {
      if (map[j] !== '#' && dist[j] === Infinity) {
        dist[j] = dist[i] + 1
        queue.push(j)
      }
    }
  return dist
}
export function issue(game: Game) {
  const d = distances(game.map, game.map.indexOf('P'))
  if (!game.map.includes('C')) return '結晶を1つ以上置いてください'
  if ([...game.map].some((v, i) => v === 'C' && !isFinite(d[i])))
    return '壁で到達できない結晶があります'
  if (
    !game.rules.some(
      (r) => r.yes === 'win' || (r.when !== 'always' && r.no === 'win'),
    )
  )
    return 'クリアにつながるルールを追加してください'
  return ''
}
export class Match {
  pos: number
  enemies: number[] = []
  crystals = new Set<number>()
  total = 0
  hp: number
  time: number
  level = 1
  get maxHP() {
    return this.game.hp + this.level - 1
  }
  get progress() {
    const parts = []
    if (
      this.game.rules.some(
        (r) => r.yes === 'level' || (r.when !== 'always' && r.no === 'level'),
      )
    )
      parts.push('Lv.' + this.level)
    if (this.game.rules.some((r) => r.on === 'twenty'))
      parts.push(this.steps + ' / 20歩')
    return parts.join(' ')
  }
  score = 0
  steps = 0
  shield = 0
  freeze = 0
  result: 'playing' | 'win' | 'lose' = 'playing'
  private clockFired = false
  private turn = 0
  constructor(readonly game: Game) {
    this.pos = game.map.indexOf('P')
    this.hp = game.hp
    this.time = game.seconds * 1000
    ;[...game.map].forEach((c, i) => {
      if (c === 'C') this.crystals.add(i)
      if (c === 'E') this.enemies.push(i)
    })
    this.total = this.crystals.size
  }
  private fire(event: Rule['on']) {
    for (const rule of this.game.rules) {
      if (rule.on !== event || this.result !== 'playing') continue
      const ok = {
        always: true,
        low: this.hp <= 1,
        late: this.time <= 10000,
        half: this.crystals.size * 2 <= this.total,
        all: this.crystals.size === 0,
      }
      switch (ok[rule.when] ? rule.yes : rule.no) {
        case 'points':
          this.score += 100
          break
        case 'bonus':
          this.score += 300
          break
        case 'damage':
          this.hp--
          break
        case 'heal':
          this.hp = Math.min(this.maxHP, this.hp + 1)
          break
        case 'level':
          this.level++
          this.hp++
          break
        case 'time':
          this.time += 5000
          break
        case 'freeze':
          this.freeze = 3000
          break
        case 'win':
          this.result = 'win'
          break
        case 'lose':
          this.result = 'lose'
          break
      }
      if (this.hp <= 0) this.result = 'lose'
    }
  }
  collect(id: number) {
    if (this.crystals.delete(id)) this.fire('crystal')
  }
  stride() {
    if (++this.steps % 10 === 0) this.fire('step')
    if (this.steps === 20) this.fire('twenty')
  }
  hit() {
    if (this.shield <= 0) {
      this.shield = 1600
      this.fire('hit')
    }
  }
  move(delta: number) {
    const to = this.pos + delta
    if (
      this.result !== 'playing' ||
      !adjacent(this.pos).includes(to) ||
      this.game.map[to] === '#'
    )
      return
    this.pos = to
    this.collect(to)
    this.stride()
    if (this.enemies.includes(this.pos)) this.hit()
  }
  tick(ms: number, grid = true) {
    if (this.result !== 'playing') return
    this.time = Math.max(0, this.time - ms)
    this.shield = Math.max(0, this.shield - ms)
    if (this.time <= 10000 && !this.clockFired) {
      this.clockFired = true
      this.fire('clock')
    }
    if (this.result !== 'playing') return
    if (!this.time) {
      this.result = 'lose'
      return
    }
    this.turn += Math.max(0, ms - this.freeze)
    this.freeze = Math.max(0, this.freeze - ms)
    if (!grid) return
    if (this.turn >= this.game.speed) {
      this.turn %= this.game.speed
      const d = distances(this.game.map, this.pos)
      this.enemies = this.enemies.map((i) =>
        adjacent(i).reduce((best, j) => (d[j] < d[best] ? j : best), i),
      )
    }
    if (this.enemies.includes(this.pos)) this.hit()
  }
}
