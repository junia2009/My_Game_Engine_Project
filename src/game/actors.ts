import * as T from 'three'
import type { Placement } from '../island'

export function token(kind: Placement['kind']) {
  const g = new T.Group()
  const hue = { P: 0x22fff4, C: 0xffbb22, E: 0xff264c, '#': 0x455776 }[kind]
  function part(
    geometry: T.BufferGeometry,
    color: number,
    y: number,
    glow = 0,
  ) {
    const item = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: glow,
        roughness: 0.36,
      }),
    )
    item.position.y = y
    g.add(item)
    return item
  }
  if (kind === '#') {
    part(new T.BoxGeometry(1.25, 1.8, 1.25), hue, 0.65)
    part(new T.BoxGeometry(1.27, 0.08, 1.27), 0x9bbcff, 1.48, 0.42)
  } else {
    const ring = part(new T.TorusGeometry(0.57, 0.042, 6, 20), hue, 0.12, 1.2)
    ring.rotation.x = Math.PI / 2
    if (kind === 'C') {
      part(new T.OctahedronGeometry(0.42), hue, 1, 0.84).scale.y = 1.62
      part(new T.CylinderGeometry(0.027, 0.027, 2, 6), hue, 1.2, 0.6)
    } else {
      part(new T.SphereGeometry(0.49, 16, 10), 0x142839, 0.92).scale.y = 0.84
      part(new T.IcosahedronGeometry(0.28, 1), hue, 1.23, 1.25)
      for (const sign of [-1, 1]) {
        const wing = part(new T.BoxGeometry(0.18, 0.15, 0.82), hue, 0.86, 0.76)
        wing.position.x = sign * 0.47
        wing.rotation.y = sign * 0.41
      }
    }
  }
  return g
}
