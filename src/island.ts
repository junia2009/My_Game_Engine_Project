import * as T from 'three'

export interface IslandConfig {
  seed: number
  hour: number
  relief: number
}
export const defaults: IslandConfig = { seed: 47, hour: 16.5, relief: 10 }

function random(seed: number) {
  let n = seed >>> 0
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0
    return n / 4294967296
  }
}
const smooth = T.MathUtils.smoothstep
export function landscape({ seed, relief }: IslandConfig) {
  const rand = random(seed)
  const table = Float32Array.from({ length: 256 * 256 }, () => rand())
  const at = (x: number, z: number) => table[(x & 255) + 256 * (z & 255)]
  function noise(x: number, z: number) {
    const i = Math.floor(x),
      j = Math.floor(z),
      u = smooth(x - i, 0, 1),
      v = smooth(z - j, 0, 1)
    return T.MathUtils.lerp(
      T.MathUtils.lerp(at(i, j), at(i + 1, j), u),
      T.MathUtils.lerp(at(i, j + 1), at(i + 1, j + 1), u),
      v,
    )
  }
  function height(x: number, z: number) {
    const d = Math.hypot(x, z)
    if (d < 11) return 0
    const f =
      noise(x / 16, z / 16) * 0.5 +
      noise(x / 7, z / 7) * 0.3 +
      noise(x / 3, z / 3) * 0.15 +
      noise(x / 0.95, z / 0.95) * 0.05
    const coast = d + 12 * (noise(10 + x / 14, z / 14) - 0.5)
    const peak =
      Math.exp(-((x + 13) ** 2 + (z + 14) ** 2) / 230) +
      0.65 * Math.exp(-((x - 18) ** 2 + (z + 7) ** 2) / 115)
    return (
      smooth(d, 11, 18) *
      ((0.1 + 1.6 * f) * relief * peak +
        (f - 0.4) * 3.4 -
        8 * smooth(coast, 26, 44))
    )
  }
  return { height, rand }
}
export const seaLevel = -1.65
export function buildIsland(config: IslandConfig) {
  const { height, rand } = landscape(config)
  const group = new T.Group()
  const land = new T.PlaneGeometry(100, 100, 160, 160).rotateX(-Math.PI / 2)
  const p = land.getAttribute('position'),
    colors = new Float32Array(p.count * 3)
  const grass = new T.Color('#619553'),
    sand = new T.Color('#ecc98e'),
    stone = new T.Color('#707678')
  const color = new T.Color(),
    snow = new T.Color(0xf3faff)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      h = height(x, z)
    p.setY(i, h)
    color
      .copy(sand)
      .lerp(grass, smooth(h, -1.18, -0.08))
      .lerp(stone, smooth(h, 3, 7))
      .lerp(snow, smooth(h, 10, 14))
      .multiplyScalar(0.77 + 0.32 * rand())
      .toArray(colors, i * 3)
  }
  land.setAttribute('color', new T.BufferAttribute(colors, 3))
  land.computeVertexNormals()
  // Match PlaneGeometry's b-d diagonal instead of sampling noise between vertices.
  function surface(x: number, z: number) {
    const a = (x + 50) * 1.6,
      b = (z + 50) * 1.6
    const i = Math.floor(a),
      j = Math.floor(b)
    if (i < 0 || j < 0 || i >= 160 || j >= 160) return -8
    const u = a - i,
      v = b - j,
      k = j * 161 + i
    if (u + v <= 1)
      return p.getY(k) * (1 - u - v) + p.getY(k + 1) * u + p.getY(k + 161) * v
    return (
      p.getY(k + 162) * (u + v - 1) +
      p.getY(k + 1) * (1 - v) +
      p.getY(k + 161) * (1 - u)
    )
  }
  const ground = new T.Mesh(
    land,
    new T.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
  )
  ground.receiveShadow = true
  group.add(ground)
  function batch(geo: T.BufferGeometry, n: number) {
    const m = new T.InstancedMesh(
      geo,
      new T.MeshStandardMaterial({ flatShading: true }),
      n,
    )
    m.count = 0
    m.castShadow = m.receiveShadow = true
    group.add(m)
    return m
  }
  const trunks = batch(new T.CylinderGeometry(0.075, 0.15, 1.7, 6), 360)
  const needles = batch(new T.ConeGeometry(1, 2.45, 8), 720)
  const rocks = batch(new T.IcosahedronGeometry(1, 0), 200)
  const obj = new T.Object3D()
  function place(
    m: T.InstancedMesh,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    tint: string,
  ) {
    obj.position.set(x, y, z)
    obj.rotation.y = rand() * 6.28
    obj.scale.set(w, h, w)
    obj.updateMatrix()
    m.setMatrixAt(m.count, obj.matrix)
    m.setColorAt(
      m.count++,
      color.set(tint).multiplyScalar(0.62 + rand() * 0.56),
    )
  }
  for (let i = 0; i < 1600; i++) {
    const x = rand() * 72 - 36,
      z = rand() * 72 - 36,
      h = surface(x, z)
    if (Math.hypot(x, z) < 11) continue
    const s = 0.5 + rand() ** 2 * 1.14
    if (h > -0.5 && h < 6 && trunks.count < 360 && rand() < 0.68) {
      place(trunks, x, h + 0.54 * s, z, s, s, '#6c4132')
      place(needles, x, h + 1.78 * s, z, s, s, '#185c46')
      place(needles, x, h + 2.65 * s, z, 0.74 * s, 0.83 * s, '#34825a')
    } else if (h > seaLevel - 0.35 && rocks.count < 200)
      place(rocks, x, h, z, s * 0.75, s * 0.61, '#808378')
  }
  return { group, height: surface, trees: trunks.count, rocks: rocks.count }
}
export function dispose(root: T.Object3D) {
  const textures = new Set<T.Texture>()
  root.traverse((o) => {
    if (o instanceof T.InstancedMesh) o.dispose()
    if (o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points) {
      o.geometry.dispose()
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
        for (const v of Object.values(mat))
          if (v instanceof T.Texture) textures.add(v)
        mat.dispose()
      }
    }
  })
  for (const tex of textures) {
    tex.dispose()
    tex.image?.close?.()
  }
}
