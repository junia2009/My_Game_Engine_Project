import * as T from 'three'

// Rigid mechanical segments attached to a joint hierarchy in metres.
export function explorer() {
  const body = new T.Group()
  const armor = new T.MeshStandardMaterial({
    color: 0xd1ecff,
    metalness: 0.32,
    roughness: 0.38,
  })
  const carbon = new T.MeshStandardMaterial({
    color: 0x102039,
    roughness: 0.55,
  })
  const light = new T.MeshStandardMaterial({
    color: 0x76ffff,
    emissive: 0x00ffe4,
    emissiveIntensity: 1.4,
  })
  const joint = (parent: T.Object3D, x: number, y: number, z = 0) => {
    const o = new T.Bone()
    parent.add(o)
    o.position.set(x, y, z)
    return o
  }
  const cube = new T.BoxGeometry()
  function panel(
    parent: T.Object3D,
    m: T.Material,
    w: number,
    h: number,
    d: number,
    y: number,
    z = 0,
  ) {
    const mesh = new T.Mesh(cube, m)
    mesh.scale.set(w, h, d)
    mesh.position.set(0, y, z)
    parent.add(mesh)
  }
  const hips = joint(body, 0, 0.72)
  const spine = joint(hips, 0, 0)
  panel(spine, carbon, 0.45, 0.46, 0.31, 0.22)
  panel(spine, armor, 0.56, 0.28, 0.36, 0.33)
  panel(spine, carbon, 0.35, 0.38, 0.16, 0.26, -0.22)
  panel(spine, light, 0.24, 0.075, 0.03, 0.33, -0.31)
  const neck = joint(spine, 0, 0.52)
  const helmet = new T.Mesh(new T.SphereGeometry(0.32, 16, 12), armor)
  helmet.scale.y = 0.9
  helmet.position.y = 0.22
  neck.add(helmet)
  panel(neck, carbon, 0.52, 0.19, 0.24, 0.22, 0.15)
  panel(neck, light, 0.39, 0.055, 0.025, 0.22, 0.28)
  const legs = [-1, 1].map((sign) => {
    const arm = joint(spine, 0.35 * sign, 0.4)
    panel(arm, armor, 0.15, 0.29, 0.19, -0.1)
    const elbow = joint(arm, 0, -0.24)
    panel(elbow, carbon, 0.15, 0.25, 0.17, -0.1)
    const thigh = joint(hips, 0.15 * sign, 0)
    panel(thigh, carbon, 0.17, 0.34, 0.19, -0.16)
    const knee = joint(thigh, 0, -0.32)
    panel(knee, armor, 0.19, 0.29, 0.2, -0.14)
    panel(knee, carbon, 0.21, 0.13, 0.32, -0.32, 0.045)
    return { arm, elbow, thigh, knee, sign }
  })
  function pose(time: number, distance: number, moving: boolean, air: boolean) {
    const phase = distance * 2.9
    hips.position.y =
      0.72 +
      (air
        ? 0.05
        : moving
          ? 0.055 * Math.abs(Math.cos(phase))
          : 0.012 * Math.sin(time * 3))
    spine.rotation.x = air ? 0.28 : moving ? 0.18 : 0
    neck.rotation.y = moving || air ? 0 : 0.28 * Math.sin(time * 1.8)
    for (const { arm, elbow, thigh, knee, sign } of legs) {
      const swing = sign * Math.sin(phase)
      thigh.rotation.x = air ? -0.7 + sign * 0.38 : moving ? -0.72 * swing : 0
      knee.rotation.x = air
        ? 1
        : moving
          ? 0.85 * Math.max(0, -sign * Math.cos(phase))
          : 0.06
      arm.rotation.x = air ? -0.3 - sign * 0.66 : moving ? swing * 0.8 : 0.08
      elbow.rotation.x = moving || air ? -0.9 : -0.2
    }
  }
  return { body, pose, light }
}

export function climate(scene: T.Scene) {
  const points = new Float32Array(360 * 3)
  for (let i = 0; i < points.length; i++)
    points[i] = (Math.sin(i * 73.137) * 981.41) % 8.5
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(points, 3))
  const drops = new T.Points(
    geometry,
    new T.PointsMaterial({
      color: 0xaaeaff,
      size: 0.052,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    }),
  )
  scene.add(drops)
  return (time: number, x: number, y: number, z: number) => {
    drops.visible = time % 36 >= 21
    if (!drops.visible) return
    drops.position.set(x, y + 4, z)
    for (let i = 1; i < points.length; i += 3)
      points[i] = 8.5 - ((time * 12 + i * 3.791) % 17)
    geometry.attributes.position.needsUpdate = true
  }
}
