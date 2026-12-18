// 파일 하나를 요약해 JSON으로 출력한다. 파일마다 새 Node 프로세스로 실행한다.
//   node parse_one.mjs <file>          → 파싱 요약 (parseSkp)
//   node parse_one.mjs <file> --scene  → 장면 요약 (buildScene, 메모리·시간 상한은 run.sh가 건다)
import { readFileSync } from 'fs';
import { parseSkp, buildScene } from 'openskp';

const file = process.argv[2];
const wantScene = process.argv.includes('--scene');
const t0 = Date.now();
let out: any;
try {
  const bytes = new Uint8Array(readFileSync(file));
  if (!wantScene) {
    const m: any = parseSkp(bytes);
    const defs = [m.root, ...Array.from(m.definitions.values())] as any[];
    let faces = 0, edges = 0;
    for (const d of defs) { faces += d.faces.length; edges += d.edges.length; }
    out = { version: m.version, defs: m.definitions.size, materials: m.materials.length, faces, edges, ms: Date.now() - t0 };
  } else {
    const scene: any = buildScene(bytes);
    const prims: any[] = scene.surfacePrimitives || [];
    let triangles = 0;
    for (const p of prims) triangles += p.indices.length / 3;
    out = { meshes: prims.length, triangles, ms: Date.now() - t0 };
  }
} catch (e: any) {
  out = { error: String(e && e.message ? e.message : e).slice(0, 160) };
}
console.log(JSON.stringify(out));
