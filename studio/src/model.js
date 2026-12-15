import { detectFormat } from '../../src/loaders/formats.js'
import { Matrix4, Box3, Vector3, BufferGeometry, BufferAttribute, Color, LoadingManager } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
export const identity = new Matrix4()
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
export const hex = (arr) =>
  '#' +
  arr
    .slice(0, 3)
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
export class SceneData {
  objects = []
  materials = []
  pages = []
  notes = []
  bounds = new Box3()
  constructor(name) {
    this.name = name
  }
  material(name, color, extra = {}) {
    if (this.materials.length >= 32767) throw Error('재질이 32,767개를 초과합니다.')
    const mat = {
      id: this.materials.length + 1,
      name,
      color,
      glow: 0,
      emission: color,
      rough: 0.74,
      reflect: 0.12,
      opacity: 1,
      ...extra,
    }
    this.materials.push(mat)
    return mat
  }
  object(name, matrix = new Matrix4(), extra = {}) {
    if (this.objects.length >= 65535) throw Error('물체가 65,535개를 초과합니다.')
    const obj = {
      id: this.objects.length + 1,
      name,
      matrix,
      parts: [],
      visible: true,
      ink: true,
      cast: true,
      ...extra,
    }
    this.objects.push(obj)
    return obj
  }
  finish() {
    const tmp = new Box3(),
      transform = new Matrix4()
    for (const obj of this.objects) {
      const b = new Box3()
      for (const p of obj.parts) {
        if (!p.geo.boundingBox) p.geo.computeBoundingBox()
        b.union(
          tmp
            .copy(p.geo.boundingBox)
            .applyMatrix4(transform.multiplyMatrices(obj.matrix, p.local || identity)),
        )
      }
      obj.center = b.getCenter(new Vector3()).toArray()
      if (obj.visible) this.bounds.union(b)
    }
    if (this.bounds.isEmpty()) throw Error('표시 가능한 형상이 없습니다.')
    this.center = this.bounds.getCenter(new Vector3()).toArray()
    this.radius = Math.max(0.05, this.bounds.getSize(new Vector3()).length() * 0.5)
    // Include hidden objects and billboard rotations when finding safe clipping space.
    this.clipRadius = this.radius
    const origin = new Vector3(),
      pivot = new Vector3(...this.center)
    for (const obj of this.objects) {
      if (!obj.billboard && obj.visible) continue
      const base = origin.setFromMatrixPosition(obj.matrix).distanceTo(pivot)
      for (const part of obj.parts) {
        const bounds = part.geo.boundingBox
        const extent = Math.max(bounds.min.length(), bounds.max.length())
        const local = part.local || identity
        const reach = origin.setFromMatrixPosition(local).length() + extent * local.getMaxScaleOnAxis()
        this.clipRadius = Math.max(this.clipRadius, base + reach * obj.matrix.getMaxScaleOnAxis())
      }
    }
    if (!Number.isFinite(this.radius)) throw Error('잘못된 모델 좌표입니다.')
    return this
  }
}
function parseSkp(file, status, signal) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([SKP_WORKER], { type: 'text/javascript' }))
    const worker = new Worker(url)
    const close = () => {
      worker.terminate()
      URL.revokeObjectURL(url)
      signal.removeEventListener('abort', abort)
    }
    const abort = () => {
      close()
      reject(new DOMException('취소됨', 'AbortError'))
    }
    if (signal.aborted) return abort()
    signal.addEventListener('abort', abort)
    worker.onmessage = ({ data: d }) => {
      if (d.stage) {
        status(d.stage)
        return
      }
      close()
      if (d.error) reject(Error(d.error))
      else resolve(d.scene)
    }
    worker.onerror = (e) => {
      close()
      reject(Error(e.message))
    }
    worker.postMessage(file, [file])
  })
}
const vec = ([x, y, z]) => [x, z, -y].map((n) => n * 0.0254)
function page(p) {
  const target = vec(p.target),
    [x, y, z] = vec(p.eye).map((n, i) => n - target[i])
  const dist = Math.max(0.001, Math.hypot(x, y, z))
  return {
    name: p.name || '파일 카메라',
    target,
    dist,
    pitch: Math.asin(y / dist),
    yaw: Math.atan2(x, z),
    fov: p.fov || 35,
    proj: p.parallel ? 'ortho' : 'persp',
    height: p.orthoHeight * 0.0254 || dist,
    hiddenLayers: p.useHiddenLayers ? p.hiddenLayers : undefined,
    roll: 0,
  }
}
async function fromSKP(data, name, status, signal) {
  const s = await parseSkp(data, status, signal),
    world = new SceneData(name)
  world.version = s.version
  if (s.unreadRootEntities) world.notes.push('루트 항목 누락 ' + s.unreadRootEntities + '개')
  const images = await Promise.all(
    s.textures.map(async (tex) => {
      try {
        return await createImageBitmap(new Blob([tex.data], { type: tex.mimeType }))
      } catch {
        world.notes.push('텍스처 디코딩 실패')
        return null
      }
    }),
  )
  const mats = s.gltfMaterials.map((m, i) => {
    const p = m.pbrMetallicRoughness,
      c = p.baseColorFactor,
      img = images[p.baseColorTexture?.index]
    return world.material(m.name || '재질 ' + (i + 1), img ? '#ffffff' : hex(c), {
      image: img,
      opacity: c[3],
      rough: p.roughnessFactor ?? 0.75,
      cull: !m.doubleSided,
    })
  })
  const meshes = new Map(
    s.meshResources.map((m) => [
      m.id,
      {
        ...m,
        parts: m.primitives.map((p) => {
          const geo = new BufferGeometry()
          geo.setAttribute('position', new BufferAttribute(p.positions, 3))
          geo.setAttribute('normal', new BufferAttribute(p.normals, 3))
          geo.setAttribute('uv', new BufferAttribute(p.uvs, 2))
          geo.setIndex(new BufferAttribute(p.indices, 1))
          return { geo, mat: mats[p.materialIndex] }
        }),
      },
    ]),
  )
  function walk(n, parent, hidden) {
    const matrix = new Matrix4().multiplyMatrices(parent, new Matrix4().fromArray(n.matrix))
    const mesh = meshes.get(n.meshResourceId)
    const hide = hidden || !!n.hidden
    if (mesh?.parts.length)
      world.object(n.name === 'ROOT' ? '기본 형상' : n.name || n.definitionName || '그룹', matrix, {
        parts: mesh.parts,
        layer: n.layer,
        visible: !hide && !s.layerHidden[n.layer],
        hidden: hide,
        billboard: mesh.billboard,
        edges: mesh.edges,
        properties: n.properties,
      })
    for (const child of n.children) walk(child, matrix, hide)
  }
  walk(s.sceneHierarchy, identity, false)
  world.pages = [s.camera, ...(s.pages || [])]
    .filter((p) => p?.eye && p.target && p.useCamera !== false)
    .map(page)
  return world.finish()
}
// Only the selected local files, embedded images and local blob URLs can be read.
async function fromThree(files, primary, ext, data) {
  const urls = [],
    world = new SceneData(primary.name)
  const manager = new LoadingManager()
  let done,
    pending = false
  const images = new Promise((resolve) => {
    done = resolve
  })
  manager.onStart = () => {
    pending = true
  }
  manager.onLoad = done
  manager.onError = () => world.notes.push('일부 외부 텍스처 누락')
  manager.setURLModifier((path) => {
    if (/^(data:|blob:)/i.test(path)) return path
    const base = decodeURIComponent(path.split(/[\\/]/).pop()).toLowerCase()
    const local = files.find((f) => f.name.toLowerCase() === base)
    if (!local) throw Error(base + ' 파일을 모델과 함께 선택해 주세요.')
    const url = URL.createObjectURL(local)
    urls.push(url)
    return url
  })
  try {
    let root
    if (ext === 'obj') {
      const obj = new OBJLoader(manager),
        mtl = files.find((f) => /\.mtl$/i.test(f.name))
      if (mtl) obj.setMaterials(new MTLLoader(manager).parse(await mtl.text(), ''))
      root = obj.parse(new TextDecoder().decode(data))
    } else if (ext === 'fbx') root = new FBXLoader(manager).parse(data, '')
    else root = (await new GLTFLoader(manager).parseAsync(data, '')).scene
    // FBX UnitScaleFactor is centimetres per file unit. Shading uses metres.
    if (ext === 'fbx') {
      const metres = (root.userData.unitScaleFactor || 1) * 0.01
      root.scale.multiplyScalar(metres)
      root.position.multiplyScalar(metres)
    }
    if (pending) await images
    root.updateMatrixWorld()
    const materials = new Map()
    function material(m) {
      if (!materials.has(m)) {
        materials.set(
          m,
          world.material(
            m.name || '재질 ' + (materials.size + 1),
            '#' + (m.color || new Color()).getHexString(),
            {
              image: m.map?.image,
              flip: m.map?.flipY,
              opacity: m.opacity ?? 1,
              rough: m.roughness ?? 0.7,
              reflect: m.metalness ?? 0.1,
              emission: '#' + (m.emissive || new Color(0)).getHexString(),
              glow: m.emissive?.getHex() ? m.emissiveIntensity || 1 : 0,
            },
          ),
        )
      }
      return materials.get(m)
    }
    root.traverse((mesh) => {
      if (!mesh.isMesh) return
      const geo = mesh.geometry
      if (!geo.attributes.normal) geo.computeVertexNormals()
      const parts = Array.isArray(mesh.material)
        ? geo.groups.map((g) => ({
            geo,
            mat: material(mesh.material[g.materialIndex]),
            start: g.start,
            count: g.count,
          }))
        : [{ geo, mat: material(mesh.material) }]
      const instances = mesh.isInstancedMesh ? mesh.count : 1
      for (let i = 0; i < instances; i++) {
        const local = new Matrix4()
        if (mesh.isInstancedMesh) mesh.getMatrixAt(i, local)
        world.object(mesh.name || '물체 ' + (world.objects.length + 1), local.premultiply(mesh.matrixWorld), {
          parts,
          visible: mesh.visible,
        })
      }
    })
    return world.finish()
  } finally {
    urls.forEach((url) => URL.revokeObjectURL(url))
  }
}
export async function loadModel(files, status, signal) {
  const primary = files.find((f) => detectFormat(f.name).status !== 'unknown')
  if (!primary) throw Error('SKP, GLB, GLTF, OBJ, FBX 파일을 선택하세요.')
  const data = await primary.arrayBuffer(),
    ext = detectFormat(primary.name).ext
  signal.throwIfAborted()
  const scene =
    ext === 'skp'
      ? await fromSKP(data, primary.name, status, signal)
      : await fromThree(files, primary, ext, data)
  scene.files = files
  signal.throwIfAborted()
  return scene
}
