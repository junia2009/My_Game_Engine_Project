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
  }

  step(gravity: number) {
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
