export type Level = 0 | 1 | 2
export class Evolve {
  level: Level = 0
  private slow = 0
  private fast = 0
  private cooldown = 0
  private total = 0
  private frames = 0
  reset() {
    this.slow = this.fast = this.total = this.frames = this.cooldown = 0
  }
  // Count whole observation windows rather than individual slow frames.
  sample(ms: number, adaptive: boolean) {
    if (ms <= 0 || ms > 1500) {
      this.reset()
      return
    }
    this.frames++
    this.total += ms
    if (this.total < 1000) return
    const mean = this.total / this.frames
    this.total = this.frames = 0
    if (adaptive && this.cooldown === 0) {
      this.slow = mean > 36 ? this.slow + 1 : 0
      this.fast = mean < 20 ? this.fast + 1 : 0
      if (
        (this.slow >= 2 && this.level < 2) ||
        (this.fast >= 7 && this.level > 0)
      ) {
        this.level = (this.level + (this.slow >= 2 ? 1 : -1)) as Level
        this.reset()
        this.cooldown = 4
      }
    } else if (this.cooldown > 0) this.cooldown--
    return { fps: 1000 / mean, ms: mean }
  }
}

export interface Barrier {
  x: number
  z: number
  r: number
  bottom: number
  top: number
  kind: 'tree' | 'rock' | 'object'
}
export class Trail {
  private cells = new Map<number, Barrier[]>()
  constructor(
    private height: (x: number, z: number) => number,
    private shore: number,
    obstacles: Barrier[],
  ) {
    for (const b of obstacles) {
      const r = b.r + 0.28
      for (let i = Math.floor(b.x - r); i <= b.x + r; i++) {
        for (let j = Math.floor(b.z - r); j <= b.z + r; j++) {
          const k = i * 256 + j
          if (!this.cells.has(k)) this.cells.set(k, [])
          this.cells.get(k)!.push(b)
        }
      }
    }
  }
  clear(x: number, z: number, h: number) {
    if (h < this.shore) return false
    const cell = this.cells.get(Math.floor(x) * 256 + Math.floor(z))
    return !cell?.some(
      (b) =>
        b.bottom < h + 1.8 &&
        b.top > h + 0.05 &&
        (x - b.x) ** 2 + (z - b.z) ** 2 < (b.r + 0.28) ** 2,
    )
  }
  spawn() {
    for (let z = 7; z <= 10; z += 0.5)
      for (let i = 0; i <= 18; i++) {
        const x = (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.5
        if (this.clear(x, z, this.height(x, z))) return { x, z }
      }
    return { x: 0, z: 10 }
  }
  move(x: number, z: number, dx: number, dz: number) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1))
    let h = this.height(x, z)
    const tryStep = (sx: number, sz: number) => {
      const next = this.height(x + sx, z + sz)
      if (
        Math.abs(next - h) > Math.hypot(sx, sz) * 1.1 ||
        !this.clear(x + sx, z + sz, next)
      )
        return false
      x += sx
      z += sz
      h = next
      return true
    }
    for (let i = 0; i < steps; i++) {
      if (!tryStep(dx / steps, dz / steps)) {
        if (dx) tryStep(dx / steps, 0)
        if (dz) tryStep(0, dz / steps)
      }
    }
    return { x, z, h }
  }
}
