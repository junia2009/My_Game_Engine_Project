import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { dispose } from './island'

export async function loadModel(file: File) {
  if (file.size > 16 * 1024 * 1024 || file.size < 28) throw Error()
  const bytes = await file.arrayBuffer()
  const view = new DataView(bytes)
  const read = (offset: number) => view.getUint32(offset, true)
  if (
    read(0) !== 0x46546c67 ||
    read(4) !== 2 ||
    read(8) !== bytes.byteLength ||
    read(16) !== 0x4e4f534a ||
    read(12) > 2 ** 20
  )
    throw Error()
  const json = JSON.parse(
    new TextDecoder().decode(new Uint8Array(bytes, 20, read(12))),
  )
  if (
    json.buffers?.length !== 1 ||
    json.buffers[0].uri !== undefined ||
    json.buffers[0].byteLength > bytes.byteLength ||
    json.images?.some((i: { uri?: string }) => i.uri !== undefined) ||
    json.nodes?.length > 2000 ||
    json.images?.length > 32 ||
    json.extensionsRequired?.length
  )
    throw Error()
  let count = 0
  for (const a of json.accessors ?? []) {
    if (
      !Number.isSafeInteger(a.count) ||
      a.count < 0 ||
      (count += a.count) > 3000000
    )
      throw Error()
  }
  const manager = new T.LoadingManager()
  manager.setURLModifier((url) => {
    if (!url.startsWith('blob:')) throw Error()
    return url
  })
  const result = await new GLTFLoader(manager).parseAsync(bytes, '')
  const root = result.scene
  const box = new T.Box3().setFromObject(root)
  const size = box.getSize(new T.Vector3())
  const extent = Math.max(size.x, size.y, size.z)
  if (!Number.isFinite(extent) || extent <= 0) {
    dispose(root)
    throw Error()
  }
  const scale = 4 / extent
  const center = box.getCenter(new T.Vector3())
  const group = new T.Group()
  group.add(root)
  group.scale.setScalar(scale)
  group.position.set(
    -center.x * scale,
    -box.min.y * scale,
    -4 - center.z * scale,
  )
  return group
}
