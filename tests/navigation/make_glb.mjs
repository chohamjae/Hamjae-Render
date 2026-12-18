// 재현 장면 GLB 생성: .build/room_V1.glb (소품 분리), .build/room_V2.glb (방+소품 한 메시)
import { buildScene, toGLB } from './scene.mjs'
import { currentNavigationMesh } from './current_budget.mjs'
import { writeFileSync, mkdirSync } from 'fs'
mkdirSync(new URL('.build/', import.meta.url), { recursive: true })
for (const [tag, merged] of [['V1', false], ['V2', true]]) {
  const scene = buildScene({ merged })
  const bytes = toGLB(scene)
  writeFileSync(new URL(`.build/room_${tag}.glb`, import.meta.url), bytes)
  const cur = currentNavigationMesh(scene)
  let tris = 0
  for (const o of scene.objects) for (const p of o.parts) tris += (p.count ?? p.geo.index.count) / 3
  console.log(tag, 'bytes', bytes.length, 'objects', scene.objects.length, 'triangles', tris, 'current preview triangles', cur.count)
}
