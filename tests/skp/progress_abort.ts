// 진행 콜백으로 장면 구성을 중단할 수 있는지 시험 (R-006 제안 가): 배치 수가 한도를 넘으면 콜백에서 예외를 던진다.
// OpenSKP는 build_scene 단계에서 배치 500개마다 onProgress를 동기 호출한다 (PROGRESS_INTERVAL = 500).
import { readFileSync } from 'fs';
import { SkpFile } from 'openskp';
const [file, limitArg] = process.argv.slice(2);
const limit = Number(limitArg);
const t0 = performance.now();
let calls = 0;
try {
  const s: any = SkpFile.fromBuffer(new Uint8Array(readFileSync(file))).buildInstancedScene({
    respectEdgeVisibility: true, includeCurveSets: false,
    onProgress: ({ stage, current }: any) => { calls++; if (stage === 'build_scene' && current > limit) throw new Error('배치 한도 초과 ' + current); },
  } as any);
  console.log(JSON.stringify({ ok: true, meshResources: s.meshResources.length, calls, ms: Math.round(performance.now() - t0), peakRssMB: Math.round(process.resourceUsage().maxRSS / 1024) }));
} catch (e: any) {
  console.log(JSON.stringify({ ok: false, error: String(e.message).slice(0, 80), calls, ms: Math.round(performance.now() - t0), peakRssMB: Math.round(process.resourceUsage().maxRSS / 1024) }));
}
