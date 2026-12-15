// Chrome에서 실행할 진입점. Base64로 받은 SKP 바이트를 파싱해 요약을 돌려준다.
import { parseSkp, buildScene } from 'openskp';

function decode(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

(globalThis as any).skpSummary = (b64: string) => {
  const bytes = decode(b64);
  const m: any = parseSkp(bytes);
  const defs = [m.root, ...Array.from(m.definitions.values())] as any[];
  let faces = 0, edges = 0;
  for (const d of defs) { faces += d.faces.length; edges += d.edges.length; }
  const scene: any = buildScene(bytes);
  const prims: any[] = scene.surfacePrimitives || [];
  let triangles = 0;
  for (const p of prims) triangles += p.indices.length / 3;
  return { version: m.version, defs: m.definitions.size, materials: m.materials.length, faces, edges, meshes: prims.length, triangles };
};
