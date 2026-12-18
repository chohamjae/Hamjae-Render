# SKP 검증 하네스 (OpenSKP 1.9.0)

고정 소스: `iamahsanmehmood/openskp` HEAD `992df76`의 `packages/typescript`. 편집기(`studio/`)와 배포 HTML은 수정하지 않는다.

## 파일

- `setup.sh`: OpenSKP 소스와 의존성 소스(fflate, earcut, flatbuffers)를 bare import로 묶는 셔틀 패키지를 만든다.
- `run.sh`: 파싱(Node) → 장면 구성(Node, 힙 1GB·120초 상한) → Chrome 오프라인 번들 → 요약 비교. `FIXTURES`로 폴더를 바꾼다.
- `budget.js`: 배치 수 사전 검사(제안). `parse()` 결과만 읽고 정의 DAG를 메모이즈해 장면을 펼치지 않고 센다.
- `budget_check.ts`, `budget_run.sh`: 사전 검사와 실제 `buildInstancedScene` 노드 수 비교.
- `worker_cost.ts`: `studio/src/skp-worker.js`와 같은 순서로 읽으며 단계별 시간과 메모리를 잰다. 순서 `current`, `edgesFirst`, `precheck`, `precheckRelease`.
- `progress_abort.ts`: `onProgress` 콜백에서 배치 한도를 넘으면 예외를 던져 장면 구성을 멈추는 방식 시험.

```
OPENSKP_DIR=... DEPS_DIR=... ESBUILD=... sh tests/skp/run.sh
sh tests/skp/budget_run.sh <파일 목록>     # 먼저 esbuild로 budget_check.ts → .build/budget_check.mjs
node --expose-gc .build/worker_cost.mjs <file.skp> current|edgesFirst
```

`.build/`, `.deps/`, `.deps-debug/`는 커밋하지 않는다.

## 결과

### 2026-12-18 · OpenSKP 저장소 전체 SKP 193개 (내용 기준 중복 제거)

TypeScript 픽스처 112개에 rust·cpp·python·dart 패키지의 고유 파일 81개를 더했다.

- 파싱: 193/193. 헤더 버전 {3.0.1}~{27.0.267}. 주 버전 3·4·5·6·7·8·13~20·23~27.
- 장면 구성: 192/193. `vff_doubling_chain.skp`는 예산 초과(힙 1GB에서 종료).
- Chrome 오프라인 번들 요약이 Node와 192/192 일치. 외부 요청 0건, 페이지 오류 0건.
- 사전 검사: 192개에서 전체 배치 수와 면 있는 배치 수가 실제 장면 노드 수와 모두 같다. `vff_doubling_chain.skp`는 배치 8,388,606개(OpenSKP CHANGELOG의 인스턴스 수와 같음), 면 있는 배치 4,194,304개로 나온다. 파싱 18ms 뒤 계산 0.1ms. 가장 오래 걸린 계산은 1.25ms.
- [요약](results/node-summary-193.json), [사전 검사](results/budget-193.json)

### 2026-12-18 · 워커 단계별 비용 (Node 22, `--expose-gc`)

OpenSKP `SkpFile`은 결과를 캐시하지 않는다. `buildInstancedScene`과 `parse()`가 각각 파일 전체를 읽는다.

| 파일 | 크기 | 장면 구성 | 두 번째 parse | 모서리 추출 | 최대 RSS (현재 순서) | 최대 RSS (모서리 먼저) |
|---|---|---|---|---|---|---|
| coedge_orientation_regression.skp | 5.50 MB | 2,662 ms | 1,471 ms | 21 ms, 664 KB | 473.5 MB | 564.8 MB |
| Untitled.skp | 0.42 MB | 326 ms | 221 ms | 5 ms, 299 KB | 136.3 MB | 146.5 MB |
| gondola_v20.skp | 0.77 MB | 208 ms | 129 ms | 2 ms, 40 KB | 110.4 MB | 113.5 MB |
| slot_boundary.skp | 0.81 MB | 228 ms | 139 ms | 9 ms, 225 KB | 110.3 MB | 122.3 MB |

- 최대 메모리는 장면 구성의 일시 할당이 대부분이다. coedge 파일은 장면 구성 뒤 464MB, 두 번째 parse 뒤 473MB다.
- 두 번째 parse는 장면 구성 시간의 약 55~70%를 더하지만 최대 메모리는 거의 늘리지 않는다.
- 모서리를 먼저 읽고 모델을 놓은 뒤 장면을 구성해도 최대 RSS는 줄지 않았다.
- [원자료](results/worker-cost.json)

### 2026-12-18 · 큰 배치 차단 방법 비교

배포 HTML에서 `vff_doubling_chain.skp`(7KB)를 열면 약 72초 뒤 페이지 전체가 종료됐다(Chrome 헤드리스, `Target crashed`). 오류 문구는 나오지 않았다. 이 작업 환경의 메모리 한도에서 본 결과다.

| 방법 | doubling chain | 일반 파일 영향 (coedge 5.5MB 기준) |
|---|---|---|
| 현재 워커 | 페이지 종료 | 최대 RSS 473.5MB, 4.15초 |
| 가: `onProgress` 배치 한도 65,535 | 66,000에서 중단, 0.58초, 131MB | 변화 없음 (콜백 2회) |
| 가: 한도 262,144 | 262,500에서 중단, 2.5초, 247MB | 변화 없음 |
| 가: 한도 1,000,000 | 1,000,500에서 중단, 9.6초, 693MB | 변화 없음 |
| 나: parse 후 `budget.js` (모델 유지) | 14ms, 52MB, 기존 65,535 문구 | 최대 RSS 564.1MB (+19%), 4.42초 |
| 나: parse 후 검사, 모델 해제, 재파싱 | 같음 | 최대 RSS 510.7MB (+8%), 6.75초 |

- 가의 한도는 전체 배치 수다. 그룹 안의 그룹도 세므로 물체 수 한도보다 넉넉히 잡는다. 고유 SKP 193개의 최대 배치 수는 372개(면 있는 배치 274개)다.
- Node 22 측정이다. Chrome 워커의 힙 한도와 정확한 메모리는 다를 수 있다.

### 2026-12-18 · `classic_scenes_2018.skp` 루트 항목 65개

- OpenSKP CHANGELOG의 픽스처 설명: SketchUp 2018 형식으로 저장한 상자와 장면 3개.
- 읽은 결과: 정점 8개(100 × 60 × 40 in), 면 6, 모서리 12, 가이드선 1, 장면 Side·Top·Corner. 설명과 같다.
- 파일 전체의 MFC 클래스 선언 19종 중 CText, CDimension, CComponentInstance, CGroup, CSectionPlane은 없다. 큰 데이터(약 234KB)는 배치되지 않은 정의 `Colin`(면 170, 모서리 3,105, 인스턴스 0)과 그 재질 24개다.
- 루트 목록은 선언 90개 중 25개를 읽고 258,503바이트에서 멈춘다. 그 위치는 위치 정보 레코드(`Boulder (CO)`, `USA`)이고 뒤에는 장면 3개, 글꼴, 스타일만 있다.
- 판단: 이 파일에서는 보이는 형상이 빠지지 않았다. 65는 선언 수와 실제 기록 수의 차이로 보인다. SketchUp으로 직접 대조하지는 않았다.

### 2026-12-15

파싱 112/112, 장면 111/112, Chrome 일치 111/111, 외부 요청 0, 페이지 오류 0.
