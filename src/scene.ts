import { readPlaces } from './game/adventure'
import { decodeGame, type Game } from './game/rules'
import type { IslandConfig } from './island'
import type { Item } from './simulation'

export const storageKey = 'stark.foundry.scene.v1'
export const maxBytes = 65536

function numberIn(value: unknown, min: number, max: number, step: number) {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < min ||
    value > max ||
    Math.abs(value / step - Math.round(value / step)) > 1e-7
  )
    throw Error('数値が範囲外です')
  return value
}

function decodeItem(value: unknown, version: number): Item {
  if (!value || typeof value !== 'object') throw Error()
  const { kind, x, y, z, radius, yaw, bounce, color } = value as Record<
    string,
    unknown
  >
  if (kind !== 'box' && kind !== 'drum' && kind !== 'ball') throw Error()
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) throw Error()
  const r = numberIn(radius, 0.2, 2, 0.1)
  const extra: Pick<Item, 'parent' | 'finish'> = {}
  if (version === 2) {
    const { parent, finish } = value as Record<string, unknown>
    if (parent !== undefined) extra.parent = numberIn(parent, 0, 99, 1)
    if (finish !== undefined) {
      if (
        finish !== 'standard' &&
        finish !== 'metal' &&
        finish !== 'glass' &&
        finish !== 'light'
      )
        throw Error()
      extra.finish = finish
    }
  }
  return {
    ...extra,
    kind,
    color,
    radius: r,
    x: numberIn(x, -6, 6, 0.1),
    y: numberIn(y, r, 12, 0.1),
    z: numberIn(z, -6, 6, 0.1),
    yaw: numberIn(yaw, -180, 180, 1),
    bounce: numberIn(bounce, 0, 1, 0.05),
  }
}

export function parseScene(raw: string) {
  if (raw.length > maxBytes) throw Error()
  const data = JSON.parse(raw)
  if (
    data?.format !== 'stark' ||
    ![1, 2].includes(data.version) ||
    !Array.isArray(data.items) ||
    data.items.length > 100
  )
    throw Error()
  const items: Item[] = data.items.map((v: unknown) =>
    decodeItem(v, data.version),
  )
  for (let i = 0; i < items.length; i++) {
    let current: number | undefined = i
    const seen = new Set<number>()
    while (current !== undefined) {
      if (!items[current] || seen.has(current)) throw Error()
      seen.add(current)
      current = items[current].parent
    }
  }
  const world: IslandConfig | undefined =
    data.world === undefined
      ? undefined
      : {
          seed: numberIn(data.world.seed, 0, 999999, 1),
          hour: numberIn(data.world.hour, 0, 23.999999, 0.000001),
          relief: numberIn(data.world.relief, 0, 18, 1),
        }
  if (world) {
    if (data.world.places !== undefined)
      world.places = readPlaces(data.world.places)
    const { actors, strokes } = data.world
    if (actors !== undefined) {
      if (!Array.isArray(actors) || actors.length > 100) throw Error()
      world.actors = actors.map(({ kind, x, z }) => {
        if (!['P', 'E', 'C', '#'].includes(kind)) throw Error()
        return {
          kind,
          x: numberIn(x, -38, 38, 0.5),
          z: numberIn(z, -38, 38, 0.5),
        }
      })
      if (
        world.actors.filter((a) => a.kind === 'P').length !== 1 ||
        world.actors.filter((a) => a.kind === 'E').length > 8
      )
        throw Error()
    }
    if (strokes !== undefined) {
      if (!Array.isArray(strokes) || strokes.length > 80) throw Error()
      world.strokes = strokes.map(({ x, z, r, delta }) => ({
        x: numberIn(x, -38, 38, 0.5),
        z: numberIn(z, -38, 38, 0.5),
        r: numberIn(r, 2, 8, 1),
        delta: numberIn(delta, -3, 3, 0.5),
      }))
    }
  }
  return {
    ...(world ? { world } : {}),
    ...(data.game === undefined ? {} : { game: decodeGame(data.game) }),
    gravity: numberIn(data.gravity, 0, 25, 0.01),
    items,
  }
}

export function encodeScene(
  items: Item[],
  gravity: number,
  world?: IslandConfig,
  game?: Game,
) {
  return JSON.stringify(
    {
      format: 'stark',
      version: 2,
      game,
      gravity,
      items,
      world: world && { ...world, hour: Math.floor(world.hour * 1e6) / 1e6 },
    },
    null,
    0,
  )
}
