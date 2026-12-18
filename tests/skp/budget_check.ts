// 사전 검사와 실제 buildInstancedScene 결과를 파일 하나에 대해 비교한다. 파일마다 새 프로세스로 실행.
//   node budget_check.mjs <file> pre    → 사전 검사만 (parseSkp)
//   node budget_check.mjs <file> scene  → 실제 장면 노드 수 (상한은 호출자가 건다)
import { readFileSync } from 'fs';
import { parseSkp, SkpFile } from 'openskp';
// @ts-ignore
import { placementBudget } from './budget.js';
const [file, mode] = process.argv.slice(2);
const bytes = new Uint8Array(readFileSync(file));
const t0 = performance.now();
try {
  if (mode === 'pre') {
    const m: any = parseSkp(bytes);
    const t1 = performance.now();
    const b = placementBudget(m);
    console.log(JSON.stringify({ ...b, placements: Number.isFinite(b.placements) ? b.placements : null, parseMs: Math.round(t1 - t0), budgetMs: +(performance.now() - t1).toFixed(2) }));
  } else {
    const s: any = SkpFile.fromBuffer(bytes).buildInstancedScene({ respectEdgeVisibility: true, includeCurveSets: false } as any);
    const res = new Map(s.meshResources.map((r: any) => [r.id, r]));
    let nodes = 0, meshNodes = 0;
    const walk = (n: any, top: boolean) => {
      if (!top) nodes++;
      const r: any = n.meshResourceId != null ? res.get(n.meshResourceId) : null;
      if (r && r.primitives.length) meshNodes++;
      for (const c of n.children || []) walk(c, false);
    };
    walk(s.sceneHierarchy, true);
    console.log(JSON.stringify({ nodes, meshNodes, sceneMs: Math.round(performance.now() - t0) }));
  }
} catch (e: any) {
  console.log(JSON.stringify({ error: String(e?.message || e).slice(0, 160) }));
}
