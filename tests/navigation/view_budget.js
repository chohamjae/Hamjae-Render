// 제안: 카메라를 반영하는 이동용 간이 메시 (studio/src/navigation.js navigationMesh 대체 후보).
// 이 파일은 제안이며 편집기에 연결하지 않았다. three.js를 가져오지 않고 SceneData를 그대로 읽는다.
//
// 현재 방식과 같은 점
// - 예산(기본 110,000 삼각형), 면적 구간(4구간/옥타브), 배율 보정, 경계 구간 결정적 분배
// - 출력 배치: 정점마다 [x y z nx ny nz r g b] Float32Array, 원본·출력 버퍼에는 쓰지 않는다
// 바뀐 점
// - 우선순위 = 화면에 투영된 면적의 근사(면적 / 거리²). 가까운 물체가 먼저 남는다.
// - 시야 절두체 밖 묶음은 제외한다.
// - 큰 메시는 공간 묶음(512 삼각형)으로 나눠 거리와 절두체를 묶음마다 판단한다.
//   SKP 루트처럼 벽과 소품이 한 메시에 있어도 가까운 소품이 남는다.
// - 기하 준비 결과는 geometry별로 캐시하고, 선택만 카메라가 바뀔 때 다시 한다.

const BINS = 256
const CLUSTER = 512
const CULLED = -32768
const bucket = (a) => Math.min(BINS - 1, Math.max(0, Math.floor(Math.log2(a) * 4) + 128))
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v)
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
const prepared = new WeakMap()

function mul(a, b, o) {
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]
  return o
}

// 10비트씩 끼워 넣은 30비트 모턴 코드
function spread(v) {
  v = (v | (v << 16)) & 0x030000ff
  v = (v | (v << 8)) & 0x0300f00f
  v = (v | (v << 4)) & 0x030c30c3
  v = (v | (v << 2)) & 0x09249249
  return v
}

// geometry 한 범위의 준비: 면적 구간, 모턴 순서 묶음, 묶음 안 구간 내림차순, 묶음별 경계 구
function prepare(geo, start, count) {
  const pos = geo.attributes.position, index = geo.index
  const n = Math.floor(count / 3)
  const vid = (j) => (index ? index.getX(j) : j)
  const levels = new Uint8Array(n)
  const cen = new Float32Array(n * 3)
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  const valid = []
  for (let i = 0; i < n; i++) {
    const j = start + i * 3
    const a = vid(j), b = vid(j + 1), c = vid(j + 2)
    const ax = pos.getX(a), ay = pos.getY(a), az = pos.getZ(a)
    const bx = pos.getX(b), by = pos.getY(b), bz = pos.getZ(b)
    const qx = pos.getX(c), qy = pos.getY(c), qz = pos.getZ(c)
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = qx - ax, vy = qy - ay, vz = qz - az
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx
    const area = Math.sqrt(cx * cx + cy * cy + cz * cz)
    if (!(area > 0)) continue
    levels[i] = Math.max(1, bucket(area))
    const mx = (ax + bx + qx) / 3, my = (ay + by + qy) / 3, mz = (az + bz + qz) / 3
    cen[i * 3] = mx; cen[i * 3 + 1] = my; cen[i * 3 + 2] = mz
    if (mx < lo[0]) lo[0] = mx; if (my < lo[1]) lo[1] = my; if (mz < lo[2]) lo[2] = mz
    if (mx > hi[0]) hi[0] = mx; if (my > hi[1]) hi[1] = my; if (mz > hi[2]) hi[2] = mz
    valid.push(i)
  }
  const m = valid.length
  // 모턴 순서로 정렬 (코드 30비트 × 2^22 + 순번)
  const span = [hi[0] - lo[0] || 1, hi[1] - lo[1] || 1, hi[2] - lo[2] || 1]
  const keys = new Float64Array(m)
  const SHIFT = 4194304
  const order = m < 65536 ? new Uint16Array(m) : new Uint32Array(m)
  if (m <= SHIFT) {
    for (let k = 0; k < m; k++) {
      const i = valid[k]
      const q = (a) => Math.min(1023, Math.max(0, Math.floor(((cen[i * 3 + a] - lo[a]) / span[a]) * 1024)))
      keys[k] = (spread(q(0)) | (spread(q(1)) << 1) | (spread(q(2)) << 2)) * SHIFT + k
    }
    keys.sort()
    for (let k = 0; k < m; k++) order[k] = valid[keys[k] % SHIFT]
  } else for (let k = 0; k < m; k++) order[k] = valid[k]
  const clusters = Math.ceil(m / CLUSTER)
  const sphere = new Float32Array(clusters * 4)
  const runStart = new Uint32Array(clusters + 1)
  const runLevel = [], runCount = []
  for (let c = 0; c < clusters; c++) {
    const s = c * CLUSTER, e = Math.min(m, s + CLUSTER)
    // 묶음 안: 구간 내림차순 (구간이 같으면 원래 순서)
    const part = Array.from(order.subarray(s, e)).sort((x, y) => levels[y] - levels[x] || x - y)
    order.set(part, s)
    const bl = [Infinity, Infinity, Infinity], bh = [-Infinity, -Infinity, -Infinity]
    for (const i of part) {
      for (let v = 0; v < 3; v++) {
        const id = vid(start + i * 3 + v)
        const p = [pos.getX(id), pos.getY(id), pos.getZ(id)]
        for (let a = 0; a < 3; a++) { if (p[a] < bl[a]) bl[a] = p[a]; if (p[a] > bh[a]) bh[a] = p[a] }
      }
    }
    sphere[c * 4] = (bl[0] + bh[0]) / 2; sphere[c * 4 + 1] = (bl[1] + bh[1]) / 2; sphere[c * 4 + 2] = (bl[2] + bh[2]) / 2
    sphere[c * 4 + 3] = Math.hypot(bh[0] - bl[0], bh[1] - bl[1], bh[2] - bl[2]) / 2
    runStart[c] = runLevel.length
    for (let k = 0; k < part.length; k++) {
      const L = levels[part[k]]
      if (runLevel.length > runStart[c] && runLevel[runLevel.length - 1] === L) runCount[runCount.length - 1]++
      else { runLevel.push(L); runCount.push(1) }
    }
  }
  runStart[clusters] = runLevel.length
  return {
    levels, order, clusters, sphere, runStart,
    runLevel: Uint8Array.from(runLevel), runCount: Uint32Array.from(runCount), total: m, start,
  }
}

function cached(geo, start, count) {
  let byRange = prepared.get(geo)
  if (!byRange) prepared.set(geo, (byRange = new Map()))
  const key = start + '/' + count
  let item = byRange.get(key)
  if (!item) byRange.set(key, (item = prepare(geo, start, count)))
  return item
}

// 절두체 평면 6개 (열 우선 VP, OpenGL 클립 공간)
function planes(m) {
  const row = (i) => [m[i], m[4 + i], m[8 + i], m[12 + i]]
  const r0 = row(0), r1 = row(1), r2 = row(2), r3 = row(3)
  const out = []
  for (const [a, s] of [[r0, 1], [r0, -1], [r1, 1], [r1, -1], [r2, 1], [r2, -1]]) {
    const p = [r3[0] + s * a[0], r3[1] + s * a[1], r3[2] + s * a[2], r3[3] + s * a[3]]
    const l = Math.hypot(p[0], p[1], p[2]) || 1
    out.push(p[0] / l, p[1] / l, p[2] / l, p[3] / l)
  }
  return out
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)

// camera: three.js 카메라(projectionMatrix, matrixWorld, matrixWorldInverse, near, isOrthographicCamera)
// onTri(o, p, tri)는 평가용 콜백이다.
export function viewNavigationMesh(scene, camera, budget = 110000, onTri) {
  const VP = mul(camera.projectionMatrix.elements, camera.matrixWorldInverse.elements, new Float64Array(16))
  const P = planes(VP)
  const W = camera.matrixWorld.elements
  const ex = W[12], ey = W[13], ez = W[14]
  const ortho = !!camera.isOrthographicCamera
  const nearFloor = Math.max(camera.near || 0, 0.01)
  const hist = new Float64Array(BINS)
  const entries = []
  const M = new Float64Array(16)
  for (const o of scene.objects) {
    if (!o.visible) continue
    for (const p of o.parts) {
      const { geo, mat } = p
      if (mat.opacity < 0.2) continue
      const start = p.start || 0
      const count = p.count ?? geo.index?.count ?? geo.attributes.position.count
      const item = cached(geo, start, count)
      if (!item.total) continue
      mul(o.matrix.elements, p.local ? p.local.elements : IDENT, M)
      const sx = Math.hypot(M[0], M[1], M[2]), sy = Math.hypot(M[4], M[5], M[6]), sz = Math.hypot(M[8], M[9], M[10])
      const scaleOff = bucket(Math.max(sx * sy, sy * sz, sx * sz)) - 128
      const smax = Math.max(sx, sy, sz)
      const offs = new Int16Array(item.clusters)
      let any = false
      for (let c = 0; c < item.clusters; c++) {
        const lx = item.sphere[c * 4], ly = item.sphere[c * 4 + 1], lz = item.sphere[c * 4 + 2]
        const r = item.sphere[c * 4 + 3] * smax
        const wx = M[0] * lx + M[4] * ly + M[8] * lz + M[12]
        const wy = M[1] * lx + M[5] * ly + M[9] * lz + M[13]
        const wz = M[2] * lx + M[6] * ly + M[10] * lz + M[14]
        let out = false
        for (let k = 0; k < 24; k += 4)
          if (P[k] * wx + P[k + 1] * wy + P[k + 2] * wz + P[k + 3] < -r) { out = true; break }
        if (out) { offs[c] = CULLED; continue }
        let off = scaleOff
        if (!ortho) {
          const d = Math.max(nearFloor, Math.hypot(wx - ex, wy - ey, wz - ez) - r)
          off -= Math.round(8 * Math.log2(d))
        }
        offs[c] = off
        any = true
        for (let k = item.runStart[c]; k < item.runStart[c + 1]; k++) hist[clamp(item.runLevel[k] + off)] += item.runCount[k]
      }
      if (any) entries.push({ o, p, item, M: M.slice(), offs })
    }
  }
  let total = 0, limit = BINS
  while (limit > 0 && total < budget) total += hist[--limit]
  const take = Math.min(budget, total)
  const cut = (take - total + hist[limit]) / (hist[limit] || 1)
  const out = new Float32Array(take * 27)
  let remainder = 0.5, k = 0
  for (const { o, p, item, M, offs } of entries) {
    const { geo, mat } = p
    const pos = geo.attributes.position, nor = geo.attributes.normal, index = geo.index
    const color = rgb(mat.color)
    // 법선 행렬: 3×3 역행렬의 전치
    const a = M[0], b = M[1], c = M[2], d = M[4], e = M[5], f = M[6], g = M[8], h = M[9], i = M[10]
    const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g
    const det = a * A + b * B + c * C || 1
    const N = [A / det, B / det, C / det, (c * h - b * i) / det, (a * i - c * g) / det, (b * g - a * h) / det,
      (b * f - c * e) / det, (c * d - a * f) / det, (a * e - b * d) / det]
    for (let cl = 0; cl < item.clusters; cl++) {
      const off = offs[cl]
      if (off === CULLED) continue
      const end = (cl + 1) * CLUSTER < item.total ? (cl + 1) * CLUSTER : item.total
      for (let t = cl * CLUSTER; t < end; t++) {
        const tri = item.order[t]
        const level = clamp(item.levels[tri] + off)
        if (level < limit) break
        if (level === limit) {
          if ((remainder += cut) < 1) continue
          remainder--
        }
        if (k + 27 > out.length) break
        for (let v = 0; v < 3; v++) {
          const id = index ? index.getX(item.start + tri * 3 + v) : item.start + tri * 3 + v
          const x = pos.getX(id), y = pos.getY(id), z = pos.getZ(id)
          out[k] = M[0] * x + M[4] * y + M[8] * z + M[12]
          out[k + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]
          out[k + 2] = M[2] * x + M[6] * y + M[10] * z + M[14]
          let nx = 0, ny = 1, nz = 0
          if (nor) {
            const qx = nor.getX(id), qy = nor.getY(id), qz = nor.getZ(id)
            nx = N[0] * qx + N[3] * qy + N[6] * qz
            ny = N[1] * qx + N[4] * qy + N[7] * qz
            nz = N[2] * qx + N[5] * qy + N[8] * qz
            const l = Math.hypot(nx, ny, nz) || 1
            nx /= l; ny /= l; nz /= l
          }
          out[k + 3] = nx; out[k + 4] = ny; out[k + 5] = nz
          out[k + 6] = color[0]; out[k + 7] = color[1]; out[k + 8] = color[2]
          k += 9
        }
        if (onTri) onTri(o, p, tri)
      }
    }
  }
  return out.subarray(0, k)
}
