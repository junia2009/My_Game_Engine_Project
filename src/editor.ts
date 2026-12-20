import type { Game } from './game/rules'
import type { IslandConfig } from './island'
import type { Item } from './simulation'

export function below(items: Item[], index: number, ancestor: number) {
  while (index >= 0) {
    if (index === ancestor) return true
    index = items[index].parent ?? -1
  }
  return false
}

export function unlink(items: Item[], index: number) {
  for (const item of items) {
    if (item.parent === index) delete item.parent
    else if (item.parent !== undefined && item.parent > index) item.parent--
  }
}

export type Pose = Pick<Item, 'x' | 'y' | 'z' | 'radius' | 'yaw'>
const snap = (n: number) => Math.round(n * 10) / 10
const angle = (n: number) => ((Math.round(n) + 540) % 360) - 180

// Use the gesture's starting pose to avoid accumulating rounding errors on drag.
export function transform(
  items: Item[],
  base: Item[],
  index: number,
  patch: Partial<Pose>,
) {
  const a = base[index]
  const b = { ...a, ...patch }
  const ratio = b.radius / a.radius
  const delta = ((b.yaw - a.yaw) * Math.PI) / 180
  const c = Math.cos(delta) * ratio,
    s = Math.sin(delta) * ratio
  const changes = new Map<number, Pose>()
  for (let i = 0; i < base.length; i++) {
    if (!below(base, i, index)) continue
    const p = base[i],
      dx = p.x - a.x,
      dz = p.z - a.z
    const next =
      i === index
        ? b
        : {
            x: snap(b.x + c * dx + s * dz),
            z: snap(b.z - s * dx + c * dz),
            y: snap(b.y + (p.y - a.y) * ratio),
            radius: snap(p.radius * ratio),
            yaw: angle(p.yaw + b.yaw - a.yaw),
          }
    if (
      ![next.x, next.y, next.z, next.yaw, next.radius].every(Number.isFinite) ||
      Math.abs(next.x) > 6 ||
      Math.abs(next.z) > 6 ||
      next.radius < 0.2 ||
      next.radius > 2 ||
      next.y < next.radius ||
      next.y > 12
    )
      return false
    changes.set(i, next)
  }
  for (const [i, pose] of changes) Object.assign(items[i], pose)
  return true
}

type Snapshot = {
  items: Item[]
  gravity: number
  index: number
  game?: Game
  world?: IslandConfig
}
export class History {
  private states: Snapshot[] = []
  private cursor = -1
  get current() {
    return this.states[this.cursor]
  }
  get canUndo() {
    return this.cursor > 0
  }
  get canRedo() {
    return this.cursor < this.states.length - 1
  }
  record(state: Snapshot) {
    const last = this.current
    if (
      last &&
      last.gravity === state.gravity &&
      JSON.stringify(last.game) === JSON.stringify(state.game) &&
      JSON.stringify(last.world) === JSON.stringify(state.world) &&
      JSON.stringify(last.items) === JSON.stringify(state.items)
    )
      return
    this.states.splice(this.cursor + 1)
    this.states.push(structuredClone(state))
    if (this.states.length > 81) this.states.shift()
    this.cursor = this.states.length - 1
  }
  move(delta: 1 | -1) {
    if (!this.states[this.cursor + delta]) return
    this.cursor += delta
    return structuredClone(this.current)
  }
}
