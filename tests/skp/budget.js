// SKP 배치 수 사전 검사 (R-005 후속 제안). OpenSKP parse() 결과만 읽고 장면을 펼치지 않는다.
// 정의 DAG를 메모이즈해 O(정의 + 인스턴스)로 계산한다. buildInstancedScene의 walk와 같은 규칙:
//   - 인스턴스마다 노드 1개 (숨김 인스턴스도 노드가 된다), 참조 정의의 인스턴스를 재귀로 펼친다
//   - 정의가 없으면 그 인스턴스 아래는 비어 있다
//   - 순환 참조는 cycle=true (OpenSKP는 'Recursive component definition' 오류)
// meshPlacements: 면이 있는 정의를 가리키는 배치 + 루트 낱개 면(있으면 1). 편집기 물체 수 한도(65,535)와 비교한다.
// placedFaces: 펼쳤을 때의 면 수 (삼각형 수의 하한).
export function placementBudget(model) {
  const defs = model.definitions
  const memo = new Map()
  const active = new Set()
  function visit(id) {
    const hit = memo.get(id)
    if (hit) return hit
    if (active.has(id)) return { nodes: Infinity, meshNodes: Infinity, faces: Infinity, cycle: true }
    const d = id === 'ROOT' ? model.root : defs.get(id)
    if (!d) return { nodes: 0, meshNodes: 0, faces: 0, cycle: false }
    active.add(id)
    let nodes = 0, meshNodes = 0, faces = 0, cycle = false
    for (const inst of d.instances || []) {
      const child = visit(inst.refIdx)
      const target = defs.get(inst.refIdx)
      const own = target ? target.faces.length : 0
      nodes += 1 + child.nodes
      meshNodes += (own > 0 ? 1 : 0) + child.meshNodes
      faces += own + child.faces
      cycle = cycle || child.cycle
    }
    active.delete(id)
    const r = { nodes, meshNodes, faces, cycle }
    memo.set(id, r)
    return r
  }
  const r = visit('ROOT')
  const rootFaces = model.root.faces.length
  return {
    placements: r.nodes,
    meshPlacements: r.meshNodes + (rootFaces > 0 ? 1 : 0),
    placedFaces: r.faces + rootFaces,
    cycle: r.cycle,
  }
}

// 편집기에 넣을 때의 판정 예: 물체 한도를 넘으면 장면 구성 전에 같은 문구로 중단한다.
export function checkBudget(model, { maxObjects = 65535, maxPlacements = 1000000 } = {}) {
  const b = placementBudget(model)
  if (b.cycle) return { ok: false, reason: '구성 요소가 자기 자신을 포함합니다.', ...b }
  if (b.meshPlacements > maxObjects) return { ok: false, reason: '물체가 65,535개를 초과합니다.', ...b }
  if (b.placements > maxPlacements) return { ok: false, reason: '구성 요소 배치가 너무 많습니다.', ...b }
  return { ok: true, ...b }
}
