// 재현 장면에서 현재 방식과 제안 방식의 이동 미리보기를 전체 렌더와 비교한다.
// 출력: 화면 픽셀 일치율, 소품 픽셀 보존율, 사라진 소품 목록, 선택 시간.
import { buildScene, sourceOf } from './scene.mjs'
import { currentNavigationMesh } from './current_budget.mjs'
import { viewNavigationMesh } from './view_budget.js'
import { perspectiveCamera, viewProjection, Raster } from './raster.mjs'
import { writeFileSync, mkdirSync } from 'fs'

const W = 480, H = 270
export const CAMERAS = {
  C1_room_table: { eye: [2.6, 1.55, 2.0], target: [-0.6, 0.6, -1.2], near: 0.05 },
  C2_room_corner: { eye: [-2.8, 1.6, 1.8], target: [2.4, 0.9, -1.6], near: 0.05 },
  C3_street: { eye: [16, 1.7, 70], target: [16, 6, -40], near: 0.05 },
  C4_aerial: { eye: [520, 420, 760], target: [0, 10, 0], near: 0.3 },
}

function worldTri(o, p, tri, out) {
  const geo = p.geo, pos = geo.attributes.position, idx = geo.index, e = o.matrix.elements, s = p.start || 0
  for (let v = 0; v < 3; v++) {
    const id = idx ? idx.getX(s + tri * 3 + v) : s + tri * 3 + v
    const x = pos.getX(id), y = pos.getY(id), z = pos.getZ(id)
    out[v * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]
    out[v * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
    out[v * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
  }
  return out
}

function renderFull(scene, vp) {
  const r = new Raster(W, H, vp), buf = new Float64Array(9)
  for (const o of scene.objects) {
    if (!o.visible) continue
    for (const p of o.parts) {
      if (p.mat.opacity <= 0) continue
      const n = (p.count ?? p.geo.index.count) / 3
      for (let t = 0; t < n; t++) r.tri(worldTri(o, p, t, buf), sourceOf(p, t))
    }
  }
  return r
}

function renderSelection(scene, vp, select) {
  const r = new Raster(W, H, vp), buf = new Float64Array(9)
  const t0 = performance.now()
  const picked = []
  select((o, p, tri) => picked.push([o, p, tri]))
  const ms = performance.now() - t0
  for (const [o, p, tri] of picked) r.tri(worldTri(o, p, tri, buf), sourceOf(p, tri))
  return { r, ms, count: picked.length }
}

function compare(full, prev, props) {
  const cat = new Map(props.map((p) => [p.srcId, p]))
  let fg = 0, same = 0
  const fullPx = new Map(), keptPx = new Map()
  for (let i = 0; i < full.id.length; i++) {
    const a = full.id[i]
    if (!a) continue
    fg++
    if (prev.id[i] === a) same++
    fullPx.set(a, (fullPx.get(a) || 0) + 1)
    if (prev.id[i] === a) keptPx.set(a, (keptPx.get(a) || 0) + 1)
  }
  let propFull = 0, propKept = 0
  const missing = []
  for (const [id, n] of fullPx) {
    const p = cat.get(id)
    if (p.category !== 'prop') continue
    propFull += n
    propKept += keptPx.get(id) || 0
    if (n >= 50 && (keptPx.get(id) || 0) / n < 0.1) missing.push(`${p.name}(${n}px)`)
  }
  const visibleProps = [...fullPx].filter(([id, n]) => cat.get(id).category === 'prop' && n >= 50).length
  return {
    pixelMatch: +(same / fg).toFixed(4),
    propPixelsKept: propFull ? +(propKept / propFull).toFixed(4) : null,
    visibleProps, missingProps: missing,
  }
}

const results = []
mkdirSync(new URL('.build/', import.meta.url), { recursive: true })
for (const merged of [false, true]) {
  const scene = buildScene({ merged })
  const variant = merged ? 'V2_merged_room' : 'V1_separate_props'
  // 준비(geometry 캐시) 시간은 첫 호출에 포함되므로 따로 잰다
  const warmCam = perspectiveCamera(CAMERAS.C1_room_table)
  let t0 = performance.now()
  viewNavigationMesh(scene, warmCam)
  const prepMs = performance.now() - t0
  for (const [name, c] of Object.entries(CAMERAS)) {
    const cam = perspectiveCamera(c)
    const vp = viewProjection(cam)
    const full = renderFull(scene, vp)
    const cur = renderSelection(scene, vp, (cb) => currentNavigationMesh(scene, 110000, cb))
    const prop = renderSelection(scene, vp, (cb) => viewNavigationMesh(scene, cam, 110000, cb))
    const row = {
      variant, camera: name,
      current: { triangles: cur.count, ms: +cur.ms.toFixed(1), ...compare(full, cur.r, scene.props) },
      proposed: { triangles: prop.count, ms: +prop.ms.toFixed(1), ...compare(full, prop.r, scene.props) },
      proposedPrepareMs: +prepMs.toFixed(0),
    }
    results.push(row)
    console.log(JSON.stringify(row))
    writeFileSync(new URL(`.build/ids_${variant}_${name}.bin`, import.meta.url),
      Buffer.concat([full.id, cur.r.id, prop.r.id].map((a) => Buffer.from(a.buffer))))
  }
}
writeFileSync(new URL('.build/simulation.json', import.meta.url), JSON.stringify({ W, H, cameras: CAMERAS, results }, null, 1))
