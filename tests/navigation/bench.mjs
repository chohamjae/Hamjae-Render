// 장면 크기별 선택 시간 (Node, 같은 V8): 현재 방식 1회, 제안 방식 준비 1회와 선택 반복의 중앙값
import { buildScene } from './scene.mjs'
import { currentNavigationMesh } from './current_budget.mjs'
import { viewNavigationMesh } from './view_budget.js'
import { perspectiveCamera } from './raster.mjs'
import { writeFileSync, mkdirSync } from 'fs'
const rows = []
for (const grid of [8, 12, 16]) {
  const scene = buildScene({ grid })
  let tris = 0
  for (const o of scene.objects) for (const p of o.parts) tris += (p.count ?? p.geo.index.count) / 3
  let t = performance.now(); currentNavigationMesh(scene); const cur = performance.now() - t
  const cams = [0, 1, 2, 3, 4, 5].map((k) => perspectiveCamera({ eye: [2.6 - k * 0.1, 1.55, 2.0], target: [-0.6, 0.6, -1.2] }))
  t = performance.now(); viewNavigationMesh(scene, cams[0]); const first = performance.now() - t
  const runs = cams.slice(1).map((c) => { const s = performance.now(); viewNavigationMesh(scene, c); return performance.now() - s })
  runs.sort((a, b) => a - b)
  const row = { grid: `${2 * grid + 1}x${2 * grid + 1}`, objects: scene.objects.length, triangles: tris, currentMs: Math.round(cur), proposedFirstMs: Math.round(first), proposedRepeatMedianMs: Math.round(runs[2]) }
  rows.push(row); console.log(JSON.stringify(row))
}
mkdirSync(new URL('.build/', import.meta.url), { recursive: true })
writeFileSync(new URL('.build/bench.json', import.meta.url), JSON.stringify(rows, null, 1))
