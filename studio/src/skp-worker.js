import { SkpFile, isDrawableEdge } from 'openskp'
// Separate, cancellable worker. Parsed attributes are data only. Never evaluate formulas.
self.onmessage = ({ data }) => {
  try {
    const skp = SkpFile.fromBuffer(data)
    postMessage({ stage: '구성 요소와 재질 읽는 중' })
    const scene = skp.buildInstancedScene({ respectEdgeVisibility: true, includeCurveSets: false })
    if (!scene.bounds) throw Error('표시 가능한 면이 없습니다.')
    postMessage({ stage: '원본 선과 저장 구도 읽는 중' })
    // OpenSKP does not expose source edge flags on the triangulated scene.
    const model = skp.parse()
    scene.version = model.version
    scene.camera = model.camera
    const edges = new Map()
    for (const resource of scene.meshResources) {
      const id = resource.definitionId
      const def = id === 'ROOT' ? model.root : model.definitions.get(id)
      if (!def) continue
      resource.billboard = def.alwaysFacesCamera
      if (!edges.has(id)) {
        const verts = new Map(def.vertices.map((v) => [v.id, v]))
        const lines = []
        for (const e of def.edges) {
          if (!isDrawableEdge(e) || scene.layerHidden[e.layer]) continue
          const a = verts.get(e.v1Id),
            b = verts.get(e.v2Id)
          if (a && b) for (const v of [a, b]) lines.push(v.x * 0.0254, v.z * 0.0254, -v.y * 0.0254)
        }
        edges.set(id, new Float32Array(lines))
      }
      resource.edges = edges.get(id)
    }
    const transfer = new Set()
    for (const m of scene.meshResources) {
      if (m.edges) transfer.add(m.edges.buffer)
      for (const p of m.primitives)
        for (const a of [p.positions, p.normals, p.uvs, p.indices]) transfer.add(a.buffer)
    }
    postMessage({ scene }, Array.from(transfer))
  } catch (e) {
    postMessage({ error: 'SKP 읽기 실패 · ' + e.message })
  }
}
