// 재현용 합성 장면: 도시 블록(큰 면 + 창문) 안의 실내 방과 고밀도 소품.
// 스튜디오 SceneData와 같은 모양(duck typing)의 객체와 GLB 바이트를 같은 데이터에서 만든다.
// 변형 V1: 소품마다 별도 물체. V2: 방과 소품을 한 메시로 합침(SKP 루트 낱개 형상과 같은 상황).

export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

class Builder {
  constructor() { this.p = []; this.n = []; this.i = [] }
  get tris() { return this.i.length / 3 }
  quad(a, b, c, d, nrm) {
    const base = this.p.length / 3
    for (const v of [a, b, c, d]) { this.p.push(v[0], v[1], v[2]); this.n.push(nrm[0], nrm[1], nrm[2]) }
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  tri(a, b, c, nrm) {
    const base = this.p.length / 3
    for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.n.push(nrm[0], nrm[1], nrm[2]) }
    this.i.push(base, base + 1, base + 2)
  }
  // 축 정렬 상자, 면마다 n×n 분할
  box(cx, cy, cz, sx, sy, sz, n = 1) {
    const h = [sx / 2, sy / 2, sz / 2]
    const faces = [
      [0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1],
    ]
    for (const [ax, u, v, s] of faces) {
      const nrm = [0, 0, 0]; nrm[ax] = s
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
        const pt = (fa, fb) => {
          const q = [cx, cy, cz]
          q[ax] += s * h[ax]
          q[u] += (-1 + (2 * fa) / n) * h[u] * s
          q[v] += (-1 + (2 * fb) / n) * h[v]
          return q
        }
        this.quad(pt(a, b), pt(a + 1, b), pt(a + 1, b + 1), pt(a, b + 1), nrm)
      }
    }
    return this
  }
  cylinder(cx, cy, cz, r, h, seg) {
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * 2 * Math.PI, a1 = ((k + 1) / seg) * 2 * Math.PI
      const p0 = [cx + r * Math.cos(a0), cz + r * Math.sin(a0)], p1 = [cx + r * Math.cos(a1), cz + r * Math.sin(a1)]
      const am = (a0 + a1) / 2
      this.quad([p0[0], cy, p0[1]], [p1[0], cy, p1[1]], [p1[0], cy + h, p1[1]], [p0[0], cy + h, p0[1]], [Math.cos(am), 0, Math.sin(am)])
      this.tri([cx, cy + h, cz], [p1[0], cy + h, p1[1]], [p0[0], cy + h, p0[1]], [0, 1, 0])
      this.tri([cx, cy, cz], [p0[0], cy, p0[1]], [p1[0], cy, p1[1]], [0, -1, 0])
    }
    return this
  }
  sphere(cx, cy, cz, r, seg, rings) {
    const pt = (i, j) => {
      const th = (i / seg) * 2 * Math.PI, ph = (j / rings) * Math.PI
      return [cx + r * Math.sin(ph) * Math.cos(th), cy + r * Math.cos(ph), cz + r * Math.sin(ph) * Math.sin(th)]
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1)
      const m = pt(i + 0.5, j + 0.5).map((v, k) => (v - [cx, cy, cz][k]) / r)
      if (j === 0) this.tri(a, c, d, m)
      else if (j === rings - 1) this.tri(a, b, c, m)
      else this.quad(a, b, c, d, m)
    }
    return this
  }
  // XZ 평면 n×m 분할 (y 고정), wave>0이면 z 방향 물결 커튼(XY 평면)
  plane(cx, cy, cz, w, d, n, m) {
    for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) {
      const x0 = cx - w / 2 + (w * a) / n, x1 = cx - w / 2 + (w * (a + 1)) / n
      const z0 = cz - d / 2 + (d * b) / m, z1 = cz - d / 2 + (d * (b + 1)) / m
      this.quad([x0, cy, z0], [x0, cy, z1], [x1, cy, z1], [x1, cy, z0], [0, 1, 0])
    }
    return this
  }
  curtain(cx, cy, cz, w, h, n, m, amp) {
    const z = (x) => cz + amp * Math.sin(x * 9)
    for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) {
      const x0 = cx - w / 2 + (w * a) / n, x1 = cx - w / 2 + (w * (a + 1)) / n
      const y0 = cy + (h * b) / m, y1 = cy + (h * (b + 1)) / m
      this.quad([x0, y0, z(x0)], [x1, y0, z(x1)], [x1, y1, z(x1)], [x0, y1, z(x0)], [0, 0, -1])
    }
    return this
  }
  leaves(cx, cy, cz, radius, count, rand) {
    for (let k = 0; k < count; k++) {
      const u = rand() * 2 - 1, th = rand() * 2 * Math.PI, rr = radius * Math.cbrt(rand())
      const s = Math.sqrt(1 - u * u)
      const p = [cx + rr * s * Math.cos(th), cy + rr * u * 0.8, cz + rr * s * Math.sin(th)]
      const a = rand() * 2 * Math.PI, L = 0.07, W = 0.035
      const dx = [Math.cos(a) * L, 0.02, Math.sin(a) * L], dy = [-Math.sin(a) * W, 0.01, Math.cos(a) * W]
      this.quad(p, [p[0] + dx[0], p[1] + dx[1], p[2] + dx[2]],
        [p[0] + dx[0] + dy[0], p[1] + dx[1] + dy[1], p[2] + dx[2] + dy[2]],
        [p[0] + dy[0], p[1] + dy[1], p[2] + dy[2]], [0, 1, 0])
    }
    return this
  }
  append(other) {
    const base = this.p.length / 3
    for (const v of other.p) this.p.push(v)
    for (const v of other.n) this.n.push(v)
    for (const k of other.i) this.i.push(base + k)
    return this
  }
}

// three.js Matrix4.compose와 같은 순서의 연산 (위치, Y축 회전 사원수, 배율)
export function compose(t, yaw = 0, s = 1) {
  const x = 0, y = Math.sin(yaw / 2), z = 0, w = Math.cos(yaw / 2)
  const x2 = x + x, y2 = y + y, z2 = z + z
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2
  const wx = w * x2, wy = w * y2, wz = w * z2
  return [
    (1 - (yy + zz)) * s, (xy + wz) * s, (xz - wy) * s, 0,
    (xy - wz) * s, (1 - (xx + zz)) * s, (yz + wx) * s, 0,
    (xz + wy) * s, (yz - wx) * s, (1 - (xx + yy)) * s, 0,
    t[0], t[1], t[2], 1,
  ]
}

class Attr {
  constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.count = array.length / itemSize }
  getX(i) { return this.array[i * this.itemSize] }
  getY(i) { return this.array[i * this.itemSize + 1] }
  getZ(i) { return this.array[i * this.itemSize + 2] }
}
class Index {
  constructor(array) { this.array = array; this.count = array.length }
  getX(i) { return this.array[i] }
}
let geoSerial = 1
function geometry(b, src) {
  return {
    id: geoSerial++,
    attributes: { position: new Attr(new Float32Array(b.p), 3), normal: new Attr(new Float32Array(b.n), 3) },
    index: new Index(new Uint32Array(b.i)),
    src, // 평가용: 삼각형별 원래 소품 번호 (Uint16Array) 또는 단일 번호
  }
}

const COLORS = {
  ground: [0.32, 0.34, 0.3], wall: [0.55, 0.57, 0.62], window: [0.16, 0.22, 0.36], shell: [0.62, 0.6, 0.56],
  room: [0.86, 0.84, 0.8], floor: [0.55, 0.4, 0.28], table: [0.45, 0.27, 0.12], chair: [0.15, 0.35, 0.75],
  sofa: [0.75, 0.16, 0.14], plant: [0.12, 0.6, 0.18], pot: [0.7, 0.42, 0.25], shelf: [0.5, 0.33, 0.2],
  books: [0.9, 0.75, 0.1], cup: [0.95, 0.95, 0.95], bottle: [0.1, 0.55, 0.45], lamp: [1, 0.85, 0.35],
  rug: [0.9, 0.45, 0.1], tv: [0.05, 0.05, 0.06], picture: [0.6, 0.2, 0.6], curtain: [0.45, 0.25, 0.7],
  light: [1, 1, 0.9],
}
const hex = (c) => '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')

// 장면 정의: [{name, category, matKey, builder, instances:[{t, yaw}]}]
function defineScene(seed = 7, grid = 8) {
  const rand = rng(seed)
  const defs = []
  const add = (name, category, matKey, b, instances = [{ t: [0, 0, 0], yaw: 0 }]) =>
    defs.push({ name, category, matKey, b, instances })
  add('ground', 'city', 'ground', new Builder().plane(0, -0.05, 0, 600, 600, 1, 1))
  // 도시: 17×17 격자, 중앙 칸은 방이 있는 건물
  const G = grid, S = 32
  for (let gx = -G; gx <= G; gx++) for (let gz = -G; gz <= G; gz++) {
    if (gx === 0 && gz === 0) continue
    const w = 12 + rand() * 10, d = 12 + rand() * 10, h = 9 + rand() * 39
    const cx = gx * S, cz = gz * S
    add(`bldg_${gx}_${gz}`, 'city', 'wall', new Builder().box(cx, h / 2 - 0.05, cz, w, h, d))
    const win = new Builder()
    for (let y = 1.2; y + 1.6 < h; y += 3.2) {
      for (let x = -w / 2 + 1.5; x + 1.4 < w / 2; x += 3) {
        win.box(cx + x + 0.7, y + 0.8, cz + d / 2 + 0.06, 1.4, 1.6, 0.12)
        win.box(cx + x + 0.7, y + 0.8, cz - d / 2 - 0.06, 1.4, 1.6, 0.12)
      }
      for (let z = -d / 2 + 1.5; z + 1.4 < d / 2; z += 3) {
        win.box(cx + w / 2 + 0.06, y + 0.8, cz + z + 0.7, 0.12, 1.6, 1.4)
        win.box(cx - w / 2 - 0.06, y + 0.8, cz + z + 0.7, 0.12, 1.6, 1.4)
      }
    }
    add(`windows_${gx}_${gz}`, 'city', 'window', win)
  }
  // 중앙 건물 외피와 방 (실내 7 × 2.8 × 5 m, 바닥 y=0)
  add('shell', 'room', 'shell', new Builder().box(0, 5, 0, 16, 10.1, 14))
  const room = new Builder()
    .box(0, -0.1, 0, 7.4, 0.2, 5.4).box(0, 2.9, 0, 7.4, 0.2, 5.4)
    .box(-3.6, 1.4, 0, 0.2, 2.8, 5.4).box(3.6, 1.4, 0, 0.2, 2.8, 5.4)
    .box(0, 1.4, -2.6, 7.4, 2.8, 0.2).box(0, 1.4, 2.6, 7.4, 2.8, 0.2)
  add('room', 'room', 'room', room)
  // 소품
  add('rug', 'prop', 'rug', new Builder().plane(0, 0.006, 0.3, 2.6, 1.8, 120, 120))
  const table = new Builder().box(0.2, 0.74, 0.3, 1.6, 0.04, 0.9)
  for (const [x, z] of [[-0.5, -0.1], [0.9, -0.1], [-0.5, 0.7], [0.9, 0.7]]) table.box(x, 0.36, z, 0.06, 0.72, 0.06)
  add('table', 'prop', 'table', table)
  const chair = new Builder().box(0, 0.45, 0, 0.45, 0.04, 0.45).box(0, 0.73, -0.21, 0.45, 0.52, 0.04)
  for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) chair.box(x, 0.215, z, 0.04, 0.43, 0.04)
  chair.box(0, 0.5, 0.01, 0.42, 0.06, 0.42, 8)
  add('chair', 'prop', 'chair', chair, [
    { t: [-0.3, 0, -0.55], yaw: 0 }, { t: [0.7, 0, -0.55], yaw: 0 },
    { t: [-0.3, 0, 1.15], yaw: Math.PI }, { t: [0.7, 0, 1.15], yaw: Math.PI },
  ])
  const sofa = new Builder().box(0, 0.21, 0, 2.2, 0.42, 0.9, 24).box(0, 0.67, -0.34, 2.2, 0.5, 0.22, 24)
    .box(-1.0, 0.3, 0, 0.2, 0.6, 0.9, 16).box(1.0, 0.3, 0, 0.2, 0.6, 0.9, 16)
  for (const x of [-0.6, 0, 0.6]) sofa.box(x, 0.49, 0.05, 0.56, 0.14, 0.66, 12)
  add('sofa', 'prop', 'sofa', sofa, [{ t: [-0.6, 0, -2.0], yaw: 0 }])
  add('plant_pot', 'prop', 'pot', new Builder().cylinder(2.9, 0, -2.0, 0.22, 0.4, 48))
  add('plant_leaves', 'prop', 'plant', new Builder().leaves(2.9, 0.95, -2.0, 0.45, 6000, rand))
  const shelf = new Builder().box(3.3, 1.0, 0.6, 0.35, 2.0, 0.04).box(3.3, 1.0, -0.6, 0.35, 2.0, 0.04)
  for (const y of [0.05, 0.5, 0.95, 1.4, 1.85]) shelf.box(3.3, y, 0, 0.35, 0.03, 1.2)
  add('shelf', 'prop', 'shelf', shelf)
  const books = new Builder()
  for (const y of [0.07, 0.52, 0.97, 1.42]) {
    for (let z = -0.56; z < 0.54;) {
      const t = 0.03 + rand() * 0.03, h = 0.22 + rand() * 0.08
      books.box(3.3, y + h / 2, z + t / 2, 0.2, h, t)
      z += t + 0.003
    }
  }
  add('books', 'prop', 'books', books)
  add('cup', 'prop', 'cup', new Builder().cylinder(0, 0.76, 0, 0.04, 0.1, 40), [
    { t: [-0.1, 0, 0.2], yaw: 0 }, { t: [0.3, 0, 0.45], yaw: 0 }, { t: [0.6, 0, 0.1], yaw: 0 },
  ])
  add('bottle', 'prop', 'bottle', new Builder().cylinder(0, 0.76, 0, 0.035, 0.22, 32).sphere(0, 0.98, 0, 0.035, 24, 12), [
    { t: [0.4, 0, 0.25], yaw: 0 }, { t: [0.75, 0, 0.5], yaw: 0 },
  ])
  add('lamp', 'prop', 'lamp', new Builder().cylinder(-2.1, 0, -1.9, 0.015, 1.5, 16).sphere(-2.1, 1.6, -1.9, 0.18, 32, 16))
  add('tv_stand', 'prop', 'tv', new Builder().box(-3.25, 0.25, 0.2, 0.4, 0.5, 1.6).box(-3.4, 1.05, 0.2, 0.06, 0.7, 1.2))
  add('pictures', 'prop', 'picture', new Builder().box(-1.4, 1.7, -2.47, 0.6, 0.45, 0.03).box(0.0, 1.75, -2.47, 0.5, 0.6, 0.03).box(1.3, 1.65, -2.47, 0.6, 0.45, 0.03))
  add('curtain', 'prop', 'curtain', new Builder().curtain(1.6, 0.3, 2.42, 1.6, 2.4, 60, 40, 0.04))
  add('ceiling_light', 'prop', 'light', new Builder().cylinder(0, 2.74, 0.2, 0.25, 0.05, 48))
  return defs
}

// SceneData 모양의 장면. merged=true이면 방과 소품을 한 물체로 합친다.
export function buildScene({ merged = false, seed = 7, grid = 8 } = {}) {
  const defs = defineScene(seed, grid)
  const materials = new Map()
  const mat = (key) => {
    if (!materials.has(key)) materials.set(key, { id: materials.size + 1, name: key, color: hex(COLORS[key]), opacity: 1, rgb: COLORS[key] })
    return materials.get(key)
  }
  const objects = []
  const props = [] // 평가용 소품 목록: {srcId, name, category}
  const obj = (name, matrix, parts, category, srcId) =>
    objects.push({ id: objects.length + 1, name, matrix: { elements: matrix }, parts, visible: true, category, srcId })
  let src = 0
  const mergedB = new Builder(), mergedSrc = []
  for (const d of defs) {
    const g = d.instances.length > 1 || !merged || d.category === 'city' || d.name === 'shell' ? geometry(d.b) : null
    d.instances.forEach((inst, k) => {
      const srcId = ++src
      props.push({ srcId, name: d.instances.length > 1 ? `${d.name}#${k + 1}` : d.name, category: d.category, matKey: d.matKey })
      if (merged && (d.category === 'prop' || d.name === 'room')) {
        // 인스턴스 변환을 정점에 구워 넣는다
        const m = compose(inst.t, inst.yaw)
        const b = new Builder()
        for (let v = 0; v < d.b.p.length; v += 3) {
          const x = d.b.p[v], y = d.b.p[v + 1], z = d.b.p[v + 2]
          b.p.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14])
          const nx = d.b.n[v], ny = d.b.n[v + 1], nz = d.b.n[v + 2]
          b.n.push(m[0] * nx + m[4] * ny + m[8] * nz, m[1] * nx + m[5] * ny + m[9] * nz, m[2] * nx + m[6] * ny + m[10] * nz)
        }
        b.i = d.b.i.slice()
        mergedB.append(b)
        for (let t = 0; t < b.tris; t++) mergedSrc.push(srcId)
      } else {
        const geo = g
        geo.src = srcId
        if (d.instances.length > 1) geo.src = null
        obj(props.at(-1).name, compose(inst.t, inst.yaw), [{ geo, mat: mat(d.matKey), srcId }], d.category, srcId)
      }
    })
  }
  if (merged) {
    // 방과 소품 전체를 재질 하나의 프리미티브 하나로 합친다 (SKP 루트에 낱개로 그린 형상과 같은 경우)
    const geo = geometry(mergedB)
    geo.srcTri = Uint16Array.from(mergedSrc)
    obj('기본 형상', compose([0, 0, 0]), [{ geo, mat: mat('room') }], 'merged', null)
  }
  return { objects, materials: [...materials.values()], props }
}

// 평가용: 삼각형의 원래 소품 번호
export function sourceOf(part, tri) {
  const geo = part.geo
  if (geo.srcTri) return geo.srcTri[(part.start || 0) / 3 + tri]
  return part.srcId
}

// GLB 작성: 물체(부분)마다 노드 하나, 같은 geometry는 같은 메시를 공유한다.
export function toGLB(scene) {
  const meshes = [], meshOf = new Map(), nodes = [], accessors = [], views = [], chunks = []
  let offset = 0
  const pushView = (typed, target) => {
    const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength)
    const pad = (4 - (bytes.length % 4)) % 4
    views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target })
    chunks.push(bytes, new Uint8Array(pad))
    offset += bytes.length + pad
    return views.length - 1
  }
  const matIndex = new Map(scene.materials.map((m, i) => [m, i]))
  for (const o of scene.objects) {
    for (const p of o.parts) {
      const key = p.geo.id + '/' + (p.start || 0) + '/' + (p.count || 0) + '/' + p.mat.id
      if (!meshOf.has(key)) {
        const geo = p.geo, start = p.start || 0, count = p.count ?? geo.index.count
        // 부분 범위만 담은 독립 프리미티브 (정점은 공유 배열 전체를 쓰지 않고 범위로 압축)
        const idx = geo.index.array.subarray(start, start + count)
        let lo = Infinity, hi = -1
        for (const k of idx) { if (k < lo) lo = k; if (k > hi) hi = k }
        const pos = geo.attributes.position.array.slice(lo * 3, (hi + 1) * 3)
        const nor = geo.attributes.normal.array.slice(lo * 3, (hi + 1) * 3)
        const ind = Uint32Array.from(idx, (k) => k - lo)
        const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
        for (let v = 0; v < pos.length; v += 3) for (let a = 0; a < 3; a++) {
          min[a] = Math.min(min[a], pos[v + a]); max[a] = Math.max(max[a], pos[v + a])
        }
        const pv = pushView(pos, 34962), nv = pushView(nor, 34962), iv = pushView(ind, 34963)
        accessors.push({ bufferView: pv, componentType: 5126, count: pos.length / 3, type: 'VEC3', min, max })
        accessors.push({ bufferView: nv, componentType: 5126, count: nor.length / 3, type: 'VEC3' })
        accessors.push({ bufferView: iv, componentType: 5125, count: ind.length, type: 'SCALAR' })
        const a = accessors.length
        meshes.push({ primitives: [{ attributes: { POSITION: a - 3, NORMAL: a - 2 }, indices: a - 1, material: matIndex.get(p.mat) }] })
        meshOf.set(key, meshes.length - 1)
      }
      const e = o.matrix.elements
      const yaw = Math.atan2(e[8], e[0])
      nodes.push({ name: o.name, mesh: meshOf.get(key), translation: [e[12], e[13], e[14]], rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] })
    }
  }
  const json = {
    asset: { version: '2.0', generator: 'hamjae-render tests/navigation' },
    scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes,
    materials: scene.materials.map((m) => ({ name: m.name, pbrMetallicRoughness: { baseColorFactor: [...m.rgb, 1], metallicFactor: 0, roughnessFactor: 0.8 } })),
    accessors, bufferViews: views, buffers: [{ byteLength: offset }],
  }
  let jsonBytes = new TextEncoder().encode(JSON.stringify(json))
  const jpad = (4 - (jsonBytes.length % 4)) % 4
  jsonBytes = Uint8Array.from([...jsonBytes, ...new Array(jpad).fill(0x20)])
  const total = 12 + 8 + jsonBytes.length + 8 + offset
  const out = new Uint8Array(total), dv = new DataView(out.buffer)
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true)
  dv.setUint32(12, jsonBytes.length, true); dv.setUint32(16, 0x4e4f534a, true); out.set(jsonBytes, 20)
  let o2 = 20 + jsonBytes.length
  dv.setUint32(o2, offset, true); dv.setUint32(o2 + 4, 0x004e4942, true); o2 += 8
  for (const c of chunks) { out.set(c, o2); o2 += c.length }
  return out
}
