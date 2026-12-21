import { type Game, type Rule } from './rules'
import type { IslandConfig } from '../island'

const rule = (
  on: Rule['on'],
  yes: Rule['yes'],
  when: Rule['when'] = 'always',
  no: Rule['no'] = 'none',
): Rule => ({ on, when, yes, no })
const goal = rule('crystal', 'win', 'all')
const hit = rule('hit', 'damage')
const earn = rule('crystal', 'points')
interface Starter {
  name: string
  color: string
  game: Game
  world: IslandConfig
}
export const starters: Starter[] = [
  {
    name: 'アクション',
    color: '#ff917e',
    world: { seed: 99, hour: 17, relief: 13 },
    game: {
      title: 'NEON DASH',
      brief: '追跡機をかわして45秒以内に全回収。残り10秒は得点3倍！',
      hp: 3,
      seconds: 45,
      speed: 570,
      map: [
        'E.......E',
        '..##.##..',
        '..C...C..',
        '.#..#..#.',
        '..C.P.C..',
        '.#..#..#.',
        '..C...C..',
        '..##.##..',
        '....E....',
      ].join(''),
      rules: [rule('crystal', 'bonus', 'late', 'points'), hit, goal],
    },
  },
  {
    name: 'RPG',
    color: '#d3aeff',
    world: { seed: 703, hour: 6.5, relief: 16 },
    game: {
      title: '星守りの旅',
      brief:
        '星の欠片をすべて取り戻そう。1つ拾うたびにレベルが上がり、最大HPが1増えてHPも1回復。半分集めると敵を足止め。',
      hp: 4,
      seconds: 100,
      speed: 1100,
      map: [
        '....E....',
        '.###.###.',
        '..C...C..',
        '...#.#...',
        '...CP.C..',
        '...#.#...',
        '..C...C..',
        '.###.###.',
        '....E....',
      ].join(''),
      rules: [
        rule('crystal', 'level'),
        rule('crystal', 'freeze', 'half'),
        earn,
        hit,
        goal,
      ],
    },
  },
  {
    name: '探索',
    color: '#7aefc4',
    world: { seed: 218, hour: 9, relief: 5 },
    game: {
      title: '風待ちの島',
      brief:
        '敵のいない島で光のかけらを探そう。1つ拾うごとに5秒延長。すべて集めたら帰還。',
      hp: 1,
      seconds: 150,
      speed: 1000,
      map: [
        'C...C...C',
        '..##.##..',
        '.........',
        '..#...#..',
        'C...P...C',
        '..#...#..',
        '.........',
        '..##.##..',
        'C...C...C',
      ].join(''),
      rules: [earn, rule('crystal', 'time'), goal],
    },
  },
  {
    name: 'パズル',
    color: '#ffda78',
    world: { seed: 811, hour: 15, relief: 3 },
    game: {
      title: 'あと20歩',
      brief:
        '20歩以内にすべての結晶を取ろう。壁に当たっても歩数は減らない。まずは左の結晶から。',
      hp: 1,
      seconds: 120,
      speed: 900,
      map: [
        '#########',
        '#.......#',
        '#.C...C.#',
        '#..###..#',
        '#.C.P.#.#',
        '#..###..#',
        '#.C...C.#',
        '#...C...#',
        '#########',
      ].join(''),
      rules: [earn, goal, rule('twenty', 'lose')],
    },
  },
]
export function generate(index: number, turns: number) {
  const copy = structuredClone(starters[index])
  for (let n = 0; n < turns % 4; n++) {
    const map = copy.game.map
    copy.game.map = Array.from(
      { length: 81 },
      (_, i) => map[9 * (8 - (i % 9)) + Math.floor(i / 9)],
    ).join('')
  }
  if (index === 3)
    copy.game.brief = copy.game.brief.replace(
      '左',
      ['左', '上', '右', '下'][turns % 4],
    )
  copy.world.seed += turns % 4
  return copy
}
