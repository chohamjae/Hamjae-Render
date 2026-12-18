// studio/src/skp-worker.js와 같은 순서로 SKP를 읽으며 단계별 시간과 메모리를 잰다. (Node, --expose-gc)
//   order=current : buildInstancedScene → parse → 원본 모서리 추출 (현재 워커 순서, 두 결과가 동시에 살아 있음)
//   order=edgesFirst : parse → 원본 모서리 추출 → 모델 해제 → buildInstancedScene
//   order=precheck : parse → 배치 수 사전 검사(budget.js) → buildInstancedScene → 같은 모델에서 모서리 추출 (R-006 제안 가)
//   order=precheckRelease : parse → 사전 검사 → 모델 해제 → buildInstancedScene → parse → 모서리 추출 (R-006 제안 나)
import { readFileSync } from 'fs';
import { SkpFile, isDrawableEdge } from 'openskp';
// @ts-ignore
import { checkBudget } from './budget.js';

const file = process.argv[2];
const order = process.argv[3] || 'current';
const gc = (globalThis as any).gc as () => void;
const mb = (n: number) => Math.round((n / 1048576) * 10) / 10;
const stages: any[] = [];
function mark(label: string, t0: number) {
  const ms = Math.round(performance.now() - t0);
  gc(); gc();
  const m = process.memoryUsage();
  stages.push({ label, ms, heapMB: mb(m.heapUsed), arrayBuffersMB: mb(m.arrayBuffers), peakRssMB: mb(process.resourceUsage().maxRSS * 1024) });
}

function extractEdges(model: any, scene: any, layerHidden: any) {
  // 워커의 원본 모서리 루프와 같다 (정의별 Float32Array, 인치 → 미터, Y-up)
  const edges = new Map<string, Float32Array>();
  const ids = scene ? scene.meshResources.map((r: any) => r.definitionId) : ['ROOT', ...model.definitions.keys()];
  for (const id of ids) {
    const def = id === 'ROOT' ? model.root : model.definitions.get(id);
    if (!def || edges.has(id)) continue;
    const verts = new Map(def.vertices.map((v: any) => [v.id, v]));
    const lines: number[] = [];
    for (const e of def.edges) {
      if (!isDrawableEdge(e) || layerHidden[e.layer]) continue;
      const a: any = verts.get(e.v1Id), b: any = verts.get(e.v2Id);
      if (a && b) for (const v of [a, b]) lines.push(v.x * 0.0254, v.z * 0.0254, -v.y * 0.0254);
    }
    edges.set(id, new Float32Array(lines));
  }
  return edges;
}
const sum = (it: Iterable<any>, f: (x: any) => number) => { let s = 0; for (const x of it) s += f(x); return s; };

let t = performance.now();
const data = new Uint8Array(readFileSync(file)).buffer;
mark('read', t);
const opts = { respectEdgeVisibility: true, includeCurveSets: false } as any;
let scene: any, model: any, edges: Map<string, Float32Array>;
const result: any = { file: file.split('/').pop(), bytes: data.byteLength, order };
try {
  if (order === 'current') {
    t = performance.now(); const skp = SkpFile.fromBuffer(data); scene = skp.buildInstancedScene(opts); mark('instanced', t);
    t = performance.now(); model = skp.parse(); mark('parse', t);
    t = performance.now(); edges = extractEdges(model, scene, scene.layerHidden); mark('edges', t);
  } else if (order === 'precheckRelease') {
    t = performance.now(); const skp = SkpFile.fromBuffer(data); model = skp.parse(); mark('parse', t);
    t = performance.now(); const verdict = checkBudget(model); mark('precheck', t);
    result.precheck = { ok: verdict.ok, meshPlacements: verdict.meshPlacements, placements: verdict.placements };
    if (!verdict.ok) throw new Error('precheck: ' + verdict.reason);
    model = null;
    t = performance.now(); scene = skp.buildInstancedScene(opts); mark('instanced', t);
    t = performance.now(); model = skp.parse(); mark('parse2', t);
    t = performance.now(); edges = extractEdges(model, scene, scene.layerHidden); mark('edges', t);
  } else if (order === 'precheck') {
    t = performance.now(); const skp = SkpFile.fromBuffer(data); model = skp.parse(); mark('parse', t);
    t = performance.now(); const verdict = checkBudget(model); mark('precheck', t);
    result.precheck = { ok: verdict.ok, meshPlacements: verdict.meshPlacements, placements: verdict.placements };
    if (!verdict.ok) throw new Error('precheck: ' + verdict.reason);
    t = performance.now(); scene = skp.buildInstancedScene(opts); mark('instanced', t);
    t = performance.now(); edges = extractEdges(model, scene, scene.layerHidden); mark('edges', t);
  } else {
    // 같은 결과를 내려면 그려질 정의 목록이 필요하다. 루트와 모든 정의의 모서리를 먼저 만들고, 장면 구성 뒤 쓰이지 않는 것은 버린다.
    t = performance.now(); const skp = SkpFile.fromBuffer(data); model = skp.parse(); mark('parse', t);
    const hidden: Record<string, boolean> = {};
    for (const l of model.layers || []) if (l.hidden) hidden[l.name] = true;
    t = performance.now(); edges = extractEdges(model, null, hidden); mark('edges', t);
    const keep = { version: model.version, camera: model.camera, billboard: new Map([...model.definitions].map(([k, d]: any) => [k, d.alwaysFacesCamera])) };
    model = null;
    t = performance.now(); scene = skp.buildInstancedScene(opts); mark('instanced(model released)', t);
    for (const id of [...edges.keys()]) if (!scene.meshResources.some((r: any) => r.definitionId === id)) edges.delete(id);
    result.kept = !!keep.version;
  }
  let tris = 0, placements = 0;
  for (const r of scene.meshResources) for (const p of r.primitives) tris += p.indices.length / 3;
  const walk = (n: any) => { if (n.meshResourceId != null) placements++; for (const c of n.children || []) walk(c); };
  walk(scene.sceneHierarchy);
  result.meshResources = scene.meshResources.length;
  result.uniqueTriangles = tris;
  result.placements = placements;
  result.meshMB = mb(sum(scene.meshResources, (r: any) => sum(r.primitives, (p: any) => p.positions.byteLength + p.normals.byteLength + p.uvs.byteLength + p.indices.byteLength)));
  result.edgeKB = Math.round(sum(edges!.values(), (a: Float32Array) => a.byteLength) / 1024);
  result.unreadRootEntities = scene.unreadRootEntities;
} catch (e: any) {
  result.error = String(e?.message || e).slice(0, 160);
}
result.stages = stages;
result.peakRssMB = mb(process.resourceUsage().maxRSS * 1024);
console.log(JSON.stringify(result));
