import R from '@dimforge/rapier3d-compat'

export type Shape = 'ball' | 'box' | 'drum'
export interface Item {
  kind: Shape
  x: number
  y: number
  z: number
  radius: number
  yaw: number
  bounce: number
  color: string
  parent?: number
  finish?: 'metal' | 'glass' | 'light' | 'standard'
}

export const dt = 1 / 60
export class Simulation {
  private world = new R.World({ x: 0, y: -9.81, z: 0 })
  private bodies = new Map<Item, R.RigidBody>()
  ticks = 0

  constructor(items: Item[]) {
    this.world.timestep = dt
    this.world.createCollider(
      R.ColliderDesc.cuboid(100, 0.1, 100).setTranslation(0, -0.1, 0),
    )
    for (const item of items) {
      const { x, y, z, radius: r, kind, bounce } = item
      const angle = (item.yaw * Math.PI) / 360
      const body = this.world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(x, y, z)
          .setRotation({ x: 0, y: Math.sin(angle), z: 0, w: Math.cos(angle) }),
      )
      const shape =
        kind === 'box'
          ? R.ColliderDesc.cuboid(r, r, r)
          : kind === 'drum'
            ? R.ColliderDesc.cylinder(r, r)
            : R.ColliderDesc.ball(r)
      this.world.createCollider(
        shape
          .setRestitution(bounce)
          .setRestitutionCombineRule(R.CoefficientCombineRule.Max),
        body,
      )
      this.bodies.set(item, body)
    }

    // State zero includes the collider and rigid-body handles used by the editor.
    this.checkpoints.set(0, this.world.takeSnapshot())
  }

  private checkpoints = new Map<number, Uint8Array>()
  private inputs = new Map<number, number>()
  end = 0
  start = 0

  step(gravity: number) {
    if (this.ticks < this.end) {
      for (const t of this.checkpoints.keys())
        if (t > this.ticks) this.checkpoints.delete(t)
      for (const t of this.inputs.keys())
        if (t > this.ticks) this.inputs.delete(t)
    }
    this.advance(gravity)
    this.end = this.ticks
    this.start = Math.max(this.start, this.end - 600)
    this.inputs.set(this.ticks, gravity)
    if (this.ticks % 30 === 0) {
      this.checkpoints.set(this.ticks, this.world.takeSnapshot())
      for (const t of this.checkpoints.keys())
        if (t < this.start - (this.start % 30)) this.checkpoints.delete(t)
      for (const t of this.inputs.keys())
        if (t < this.start - (this.start % 30)) this.inputs.delete(t)
    }
  }

  seek(tick: number) {
    if (!Number.isInteger(tick) || tick < this.start || tick > this.end)
      throw RangeError()
    const base = tick - (tick % 30)
    const restored = R.World.restoreSnapshot(this.checkpoints.get(base)!)
    for (const [item, body] of this.bodies)
      this.bodies.set(item, restored.getRigidBody(body.handle))
    this.world.free()
    this.world = restored
    this.ticks = base
    while (this.ticks < tick) this.advance(this.inputs.get(this.ticks + 1)!)
    return this.inputs.get(tick || 1)
  }

  private advance(gravity: number) {
    if (this.world.gravity.y !== -gravity) {
      this.world.gravity = { x: 0, y: -gravity, z: 0 }
      for (const body of this.bodies.values()) body.wakeUp()
    }
    this.world.step()
    this.ticks++
  }

  body(item: Item) {
    return this.bodies.get(item)!
  }
  dispose() {
    this.world.free()
  }
}
