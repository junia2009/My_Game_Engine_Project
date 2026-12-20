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

function decodeItem(value: unknown): Item {
  if (!value || typeof value !== 'object') throw Error()
  const { kind, x, y, z, radius, yaw, bounce, color } = value as Record<
    string,
    unknown
  >
  if (kind !== 'box' && kind !== 'drum' && kind !== 'ball') throw Error()
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) throw Error()
  const r = numberIn(radius, 0.2, 2, 0.1)
  return {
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
    data.version !== 1 ||
    !Array.isArray(data.items) ||
    data.items.length > 100
  )
    throw Error()
  return {
    gravity: numberIn(data.gravity, 0, 25, 0.01),
    items: data.items.map(decodeItem) as Item[],
  }
}

export function encodeScene(items: Item[], gravity: number) {
  return JSON.stringify(
    { format: 'stark', version: 1, gravity, items },
    null,
    2,
  )
}
