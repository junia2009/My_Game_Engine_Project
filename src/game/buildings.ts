import * as T from 'three'
import { deck, type Place } from './adventure'
export function structure(p: Place, height: (x: number, z: number) => number) {
  const group = new T.Group(),
    base = height(p.x, p.z)
  group.position.set(p.x, base, p.z)
  group.rotation.y = (p.turn * Math.PI) / 2
  const wood = 0xb47148,
    trim = 0x463245,
    gold = 0xffcf69,
    mint = 0x4bf7d9
  const cube = new T.BoxGeometry()
  function piece(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    geo: T.BufferGeometry = cube,
    glow = 0,
  ) {
    const m = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: glow,
      }),
    )
    m.position.set(x, y, z)
    m.scale.set(w, h, d)
    group.add(m)
    return m
  }
  if (p.kind === 'house') {
    piece(0xe8c898, 0, 0.8, 0, 2.6, 2.2, 2.4)
    piece(
      0x276775,
      0,
      2.42,
      0,
      1,
      1,
      1,
      new T.ConeGeometry(2.34, 1.22, 4, 1, false, Math.PI / 4),
    )
    piece(trim, 0, 0.7, 1.22, 0.64, 1.46, 0.12)
    for (const s of [-1, 1]) {
      piece(wood, s * 1.23, 0.95, 1.2, 0.16, 1.96, 0.16)
      piece(gold, s * 0.78, 1.1, 1.22, 0.45, 0.55, 0.08, cube, 1).name =
        'window'
    }
    piece(trim, 0.8, 2.7, -0.55, 0.38, 1.12, 0.38)
  } else if (p.kind === 'fruit') {
    piece(0xff6385, 0, 0.63, 0, 1, 1, 1, new T.IcosahedronGeometry(0.39, 1), 1)
    piece(mint, 0.11, 1, 0, 0.33, 0.11, 0.19, cube, 0.6).rotation.z = 0.55
  } else if (p.kind === 'npc') {
    piece(
      0x234163,
      0,
      0.53,
      0,
      1,
      1,
      1,
      new T.CylinderGeometry(0.27, 0.42, 1, 10),
    )
    piece(0xffcc9f, 0, 1.27, 0, 1, 1, 1, new T.SphereGeometry(0.34, 12, 8))
    piece(0x129b92, 0, 1.62, 0, 1, 1, 1, new T.ConeGeometry(0.61, 0.47, 12))
    piece(gold, 0, 2.18, 0, 1, 1, 1, new T.OctahedronGeometry(0.23), 1)
    for (const s of [-1, 1])
      piece(trim, s * 0.12, 1.27, 0.318, 0.065, 0.09, 0.04)
  } else if (p.kind === 'zone') {
    piece(
      mint,
      0,
      0.09,
      0,
      1,
      1,
      1,
      new T.TorusGeometry(1, 0.045, 6, 36),
      1,
    ).rotation.x = Math.PI / 2
  } else {
    const { length, height: top } = deck(p, height)
    const n = length * 2
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) * 0.5 - length / 2,
        y = top(t) - base
      const road = p.kind === 'road'
      piece(
        road ? 0xc5b496 : i % 2 ? wood : 0xcb905e,
        0,
        y - 0.085,
        t,
        2,
        0.17,
        0.49,
      )
      if (p.kind === 'bridge' && i % 3 === 0)
        for (const s of [-1, 1]) {
          piece(trim, s * 1, y - 0.4, t, 0.13, 2, 0.13)
          piece(gold, s * 1, y + 0.63, t, 0.18, 0.15, 0.18, cube, 0.7)
        }
      if (p.kind === 'stairs') piece(trim, 0, y - 0.75, t, 1.85, 1.26, 0.49)
    }
  }
  return group
}
