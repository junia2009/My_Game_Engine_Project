import R from '@dimforge/rapier3d-compat'
import type { buildIsland } from './island'

export class Probe {
  private world = new R.World({ x: 0, y: -9.81, z: 0 })
  private ball: R.RigidBody
  private accumulator = 0
  constructor(island: ReturnType<typeof buildIsland>, x: number, z: number) {
    this.world.createCollider(
      R.ColliderDesc.trimesh(island.vertices, island.indices),
    )
    for (const b of island.barriers) {
      const half = (b.top - b.bottom) / 2
      const collider =
        b.kind === 'tree'
          ? R.ColliderDesc.cylinder(half, b.r)
          : R.ColliderDesc.ball(b.r)
      this.world.createCollider(
        collider.setTranslation(b.x, b.bottom + half, b.z),
      )
    }
    this.ball = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic().setCcdEnabled(true),
    )
    this.world.createCollider(
      R.ColliderDesc.ball(0.65).setRestitution(0.68),
      this.ball,
    )
    this.drop(island.height(x, z) + 6, x, z)
  }
  drop(y: number, x: number, z: number) {
    this.accumulator = 0
    this.ball.setTranslation({ x, y, z }, true)
    this.ball.setLinvel({ x: 2, y: 0, z: 1.6 }, true)
    this.ball.setAngvel({ x: 0, y: 0, z: 0 }, true)
  }
  advance(dt: number) {
    this.accumulator += Math.min(dt, 0.1)
    while (this.accumulator >= 1 / 60) {
      this.world.step()
      this.accumulator -= 1 / 60
    }
    return this.ball.translation()
  }
  dispose() {
    this.world.free()
  }
}
