import { TransformControls } from 'three/addons/controls/TransformControls.js'
import type { Pose } from './editor'
export type Tool = 'select' | 'translate' | 'rotate' | 'scale'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Item, Simulation } from './simulation'

export function viewport(
  host: HTMLElement,
  select: (item: Item) => void,
  edit: (pose: Partial<Pose>) => void,
  commit: () => void,
) {
  const renderer = new T.WebGLRenderer({ antialias: true })
  let exploring = false
  const canvas = renderer.domElement
  host.append(canvas)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene()
  scene.background = new T.Color(0x080f1b)
  scene.fog = new T.FogExp2(0x080f1b, 0.043)
  const camera = new T.PerspectiveCamera(46, 1, 0.05, 250)
  const controls = new OrbitControls(camera, canvas)
  controls.maxPolarAngle = Math.PI * 0.495
  controls.maxDistance = 45
  controls.minDistance = 2
  function home() {
    camera.position.set(8, 7, 12)
    controls.target.set(0, 2.4, 0)
    controls.update()
  }
  home()
  new ResizeObserver(() => {
    const w = host.clientWidth,
      h = host.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }).observe(host)

  const key = new T.DirectionalLight(0xfff4df, 3.3)
  key.position.set(6, 12, 5)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, {
    left: -12,
    right: 12,
    bottom: -12,
    top: 12,
  })
  key.shadow.normalBias = 0.025
  const rim = new T.DirectionalLight(0x55cfff, 4)
  rim.position.set(-4, 3, -6)
  const floor = new T.Mesh(
    new T.PlaneGeometry(200, 200),
    new T.MeshStandardMaterial({ color: 0x102038 }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  const grid = new T.GridHelper(100, 100, 0x47d6ff, 0x397499)
  grid.position.y = 0.018
  const outline = new T.BoxHelper(new T.Object3D(), 0x70f7ff)
  scene.add(
    key,
    rim,
    new T.HemisphereLight(0xd0eeff, 0x6688bc, 1.2),
    floor,
    grid,
    outline,
  )
  const geometries = {
    ball: new T.SphereGeometry(1, 48, 32),
    box: new T.BoxGeometry(2, 2, 2),
    drum: new T.CylinderGeometry(1, 1, 2, 48),
  }
  const meshes = new Map<
    Item,
    T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  >()
  const gizmo = new TransformControls(camera, canvas)
  scene.add(gizmo.getHelper())
  gizmo.setSize(0.86)
  let mode: Tool = 'select'
  let used = false
  gizmo.addEventListener('dragging-changed', () => {
    controls.enabled = !gizmo.dragging
    if (gizmo.dragging) used = true
    else commit()
  })
  const snap = (n: number) => Math.round(n * 10) / 10
  gizmo.addEventListener('objectChange', () => {
    const obj = gizmo.object
    if (!obj || !gizmo.dragging) return
    if (mode === 'translate')
      edit({
        x: snap(obj.position.x),
        y: snap(obj.position.y),
        z: snap(obj.position.z),
      })
    if (mode === 'rotate') {
      const q = obj.quaternion
      edit({
        yaw:
          ((Math.round(T.MathUtils.radToDeg(2 * Math.atan2(q.y, q.w))) + 540) %
            360) -
          180,
      })
    }
    if (mode === 'scale') {
      const axis = gizmo.axis?.[0]?.toLowerCase()
      const value =
        axis === 'y' ? obj.scale.y : axis === 'z' ? obj.scale.z : obj.scale.x
      const radius = Math.max(0.2, Math.min(2, snap(value)))
      edit({ radius, y: Math.max(radius, obj.position.y) })
    }
  })
  canvas.addEventListener('pointerdown', () => (used = false), true)
  canvas.addEventListener('pointercancel', () => gizmo.pointerUp(null))
  const ray = new T.Raycaster()
  let start = new T.Vector2()
  canvas.addEventListener('pointerdown', (e) => start.set(e.clientX, e.clientY))
  canvas.addEventListener('pointerup', (e) => {
    if (
      exploring ||
      used ||
      start.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 4
    )
      return
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      camera,
    )
    const hit = ray.intersectObjects([...meshes.values()])[0]
    if (hit) select(hit.object.userData.item)
  })
  return {
    home,
    renderer,
    objects: () => meshes.values(),
    explore(active: boolean) {
      exploring = active
      controls.enabled = gizmo.enabled = !active
    },
    tool(value: Tool) {
      mode = value
      gizmo.showX = gizmo.showZ = mode !== 'rotate'
      if (mode !== 'select') gizmo.setMode(mode)
      else gizmo.detach()
    },
    add(item: Item) {
      const mesh = new T.Mesh(
        geometries[item.kind],
        new T.MeshStandardMaterial({
          color: item.color,
          metalness: 0.28,
          roughness: 0.27,
        }),
      )
      mesh.castShadow = mesh.receiveShadow = true
      mesh.userData.item = item
      meshes.set(item, mesh)
      scene.add(mesh)
    },
    remove(item: Item) {
      const mesh = meshes.get(item)!
      if (gizmo.object === mesh) gizmo.detach()
      scene.remove(mesh)
      mesh.material.dispose()
      meshes.delete(item)
    },
    draw(selected: Item | undefined, sim?: Simulation) {
      for (const [item, mesh] of meshes) {
        mesh.scale.setScalar(item.radius)
        mesh.material.color.set(item.color)
        const m = mesh.material
        const glass = item.finish === 'glass',
          metal = item.finish === 'metal'
        if (m.transparent !== glass) {
          m.transparent = glass
          m.needsUpdate = true
        }
        m.opacity = glass ? 0.36 : 1
        m.depthWrite = !glass
        m.metalness = metal ? 0.86 : glass ? 0 : 0.28
        m.roughness = metal ? 0.17 : glass ? 0.06 : 0.27
        m.emissive.set(item.finish === 'light' ? item.color : 0)
        m.emissiveIntensity = 1.4
        mesh.castShadow = !glass
        if (sim) {
          mesh.position.copy(sim.body(item).translation())
          mesh.quaternion.copy(sim.body(item).rotation())
        } else {
          mesh.position.set(item.x, item.y, item.z)
          mesh.rotation.set(0, T.MathUtils.degToRad(item.yaw), 0)
        }
      }
      const target =
        selected && !sim && mode !== 'select' ? meshes.get(selected) : undefined
      if (target !== gizmo.object) {
        if (target) gizmo.attach(target)
        else gizmo.detach()
      }
      outline.visible = !!selected
      if (selected) outline.setFromObject(meshes.get(selected)!)
      renderer.render(scene, camera)
      return renderer.info.render.calls
    },
  }
}
