# ARCHITECTURE

## 2026-12-18 · 선의 최소 굵기와 가는 물체

`style.js`와 `properties.js`는 최종 영상 기준 1~7px를 사용한다. `io.js`는 이전 프리셋과 프로젝트를 불러올 때 두 펜에 같은 제한을 적용한다. `composite.glsl`은 내부 표본 배율을 적용하기 전에 최솟값을 보장한다. `clean.glsl`은 끝점을 보존하고 양쪽 선이 정렬된 빈 표본에 깊이 검사를 적용한다.

어안 구도에서 큐브맵에 기록되지 않은 전선은 화면 필터로 복구하기 어렵다. `scenes.js`에서 축을 아는 막대와 가느다란 직육면체에만 로컬 축을 지정한다. `render.js`가 양 끝점을 일괄 전송한다. `stroke.vert.glsl`이 카메라에 투영한 선분을 감싸는 사각형을 만들고 `stroke.frag.glsl`이 선분까지의 픽셀 거리와 가림 깊이를 검사한다. 곡선 투시는 한 선분을 네 조각으로 나눈다. 겹치는 선분은 최대 피복률을 사용한다. 기존 원본 선 텍스처의 녹색 채널을 재사용하며 외곽선과 최종 합성에만 적용한다. 외부 모델의 경계 상자에서 임의로 중심선을 만들지 않는다.

## 선화와 조작 중 미리보기 · 2026-12-15

`studio/src/render.js`는 원본 선을 기하별로 묶고 배치별 모델 행렬과 물체 ID를 전달한다. `edge.frag.glsl`은 깊이로 복원한 가시 면과 선 사이의 거리를 법선 방향으로 검사한다. 같은 평면에서 물체 ID가 번갈아 나타나는 부분은 가짜 이음선을 억제한다. `clean.glsl`은 3×3 이웃에서 양방향으로 이어진 선을 찾는다. AO와 그림자 채널은 그대로 둔다.

정밀 제도는 내부 가로·세로 해상도와 선 굵기를 각각 두 배로 계산한다. `finish.glsl`은 알파를 먼저 곱해 네 표본을 합치고 ID·깊이·노멀에는 개별 표본을 사용한다. 가로와 세로의 두 배가 GPU 한도 이내이고 내부 화면이 940만 화소 이하일 때만 적용한다. 원근에 따른 자동 선 두께 조절은 없다.

`studio/src/navigation.js`는 원본 삼각형 면적의 분포에 따라 최대 11만 개를 정적으로 선택한다. 이동 시 간이 조명과 별도 버퍼만 사용한다. 자동 기준은 30만 삼각형, 물체 800개, 렌더 배치 500개 중 하나를 초과한 경우다. 정지·선택·파일 출력에는 원본 버퍼를 쓴다. Face Me 그림자는 태양 기준으로 고정하고 가시 인스턴스만 카메라를 따라 회전한다.

## 통합 실행 경로 · 2026-12-15

- `npm run build` → `tools/build-editor.mjs` → `studio/build.mjs` → `dist/index.html`. esbuild가 JS, GLSL, CSS, SKP Worker와 라이선스를 한 파일에 넣는다. `studio/src/app.js`가 진입점이다.
- `src/rendering/gl.js`의 컨텍스트, 컴파일러와 기능 감지, `src/camera/orbitCamera.js`의 위치·드래그·휠, `src/loaders/formats.js`의 형식 판정을 공유한다. `src/scene/city.js`의 중첩 월드 행렬을 아홉 번째 내장 장면에 사용한다.
- `planStudioTargets`와 `mesh.frag.glsl`이 RGBA8 네 개를 기본색, 월드 법선, 압축 ID, 발광 순으로 연결한다. 깊이는 DEPTH_COMPONENT24다. `studio/src/render.js`가 가시 면과 그림자, 원본 선, 차폐·마스크, 블룸, 레이어와 출력 단계를 수행한다. 골격의 FBO를 중복 생성하지 않는다.
- `studio/src/model.js`가 파일을 읽고 SKP의 경우 인라인 Worker를 호출한다. `studio/src/io.js`가 프로젝트와 이미지 출력을 담당한다. [그래픽 규격과 R-001~004 답변](studio/CONTRACT.md)을 참고한다.

## PR #1 기반 모듈의 설계 기록

아래는 `npm run build:skeleton`으로 분리한 초기 테스트 경로에 해당한다. 편집기에서 사용하는 렌더 타깃과 색 공간은 위 통합 규격을 따른다.

## 개요
WebGL2 기반 웹툰 3D 배경 렌더러. 개발은 `src/`의 여러 ES 모듈로 하고, `tools/build.mjs`가 모든 모듈과 CSS를 **단일 HTML**(`dist/skeleton/index.html`)로 묶는다. 최종 HTML은 `file://`에서 외부 요청 없이 실행된다.

WebGL2가 기본 환경이다. WebGPU는 지원 환경에서 선택적으로 쓰며 강제하지 않는다.

## 디렉터리 구조
```
src/
  core/        앱 조립부 (컨텍스트, 루프, 입력 연결)           Claude
  math/        행렬, 난수                                     Claude
  scene/       장면 노드, 박스 지오메트리, 테스트 도시        Claude
  camera/      오비트 카메라                                  Claude
  materials/   재질 정의 (예정)                               Claude
  shaders/     GLSL 소스 (JS 문자열 모듈)                     ChatGPT 독립 수정 가능
  rendering/   GL 유틸, 기본 렌더러, 렌더 타깃 계획/FBO        Claude (기반), ChatGPT (패스 추가)
  postprocessing/  후처리 패스 (예정)                         ChatGPT
  compositing/     레이어 합성 (예정)                         ChatGPT
  presets/         그래픽 프리셋 데이터 (예정)                ChatGPT
  loaders/     파일 형식 감지, 로더 (예정)                    Claude
  export/      PNG/PSD 출력 (예정)                            Claude
  ui/          오버레이 (UI 로직 분리)                        ChatGPT 개선 담당
  index.html   번들 템플릿 (<!--BUNDLE--> 자리표시자)
  main.js      엔트리
tools/build.mjs    단일 HTML 빌드 (외부 의존성 없음)
tests/unit/        Node 내장 테스트 러너 기반 단위 테스트
tests/verify_offline.py  Playwright 기반 실행/렌더링 검증
```

## 빌드 규칙
- 지원 문법: 이름 있는 `import { a as b } from "./x.js"`, `export function|const|let|var|class`, `export { a as b }`.
- 미지원: 기본 export, 네임스페이스 import, 순환 의존성. 감지되면 빌드 실패.
- 결과물 검사: 외부 `<script src>`, `<link>`, `@import`, `http(s)://` URL, 번들 내부 `</script` 문자열이 있으면 빌드 실패.
- 실행: `npm run build:skeleton` → `dist/skeleton/index.html`. 단위 테스트는 `npm run test:unit`.

## 모듈 담당과 상태
| 모듈 | 담당 | 상태 |
|---|---|---|
| 앱 조립 (core/app.js) | Claude | 골격 완료 |
| 행렬/법선 행렬 (math/mat4.js) | Claude | 완료, 단위 테스트 있음 |
| 장면 노드 (scene/node.js) | Claude | 완료 (중첩, 회전, 거울 반전, 캐싱) |
| 오비트 카메라 (camera/orbitCamera.js) | Claude | 드래그/휠 완료, WASD 미구현 |
| 기본 셰이더 (shaders/basic.js) | Claude 초안 → ChatGPT 개선 | 램버트 + 안개 |
| 기본 렌더러 (rendering/renderer.js) | Claude | Beauty 패스 한 장 |
| 렌더 타깃 (rendering/renderTargets*.js) | Claude 설계, ChatGPT 패스 추가 | 할당/검증 완료, 패스에 아직 미사용 |
| 파일 형식 감지 (loaders/formats.js) | Claude | 감지와 안내만. 파싱 없음 |
| 선화, 조명 고급, 멀티패스, 컴포지팅, 프리셋, UI | ChatGPT | 미착수 |
| SKP 파서, GLB/GLTF/OBJ/FBX 로더 | Claude | 미착수 (SKP 조사 진행 예정) |

## 법선 행렬 (R-002 결정)
- 법선 변환은 **모델 행렬 상단 3×3의 역전치**다. 회전, 비균등 스케일, 중첩 변환, 거울 반전에서 모두 맞다.
- CPU에서 노드 생성 시 한 번 계산해 `node.normalMatrix`에 캐싱한다 (매 프레임 계산하지 않음).
- 셰이더에는 `uniform mat3 uNormalMatrix`로 전달한다 (열 우선 9개 값).
- 계산 방식: 여인자 행렬 / det. 식은 `src/math/mat4.js`의 `normalMatrixFromModel`.
- 특이 행렬(|det| < 1e-12)은 `RangeError`를 던진다. 노드 생성이 실패하므로 잘못된 장면이 그려지지 않는다.
- 거울 반전(det < 0)이면 `node.mirrored = true`가 되고, 드로우 시 `gl.frontFace(CW)`로 앞면 기준을 뒤집는다.
- 검증: 기준 역행렬 (가우스-조던)과 200개 난수 변환 비교 (`tests/unit/mat4.test.mjs`).

## 셰이더 인터페이스 규약
모든 셰이더 파일(`src/shaders/*.js`)은 다음을 따른다. 고급 셰이더도 같은 이름을 쓴다.
- 버전: `#version 300 es`, `precision highp float;`
- 정점 입력: `aPos` (vec3), `aNor` (vec3). 추가 입력은 `aUV`, `aMatId`처럼 `a` 접두사 사용.
- 공통 uniform: `uVP` (mat4, 뷰-투영), `uM` (mat4, 모델), `uNormalMatrix` (mat3, 역전치), `uCamPos` (vec3).
- 출력 변수: 프래그먼트 출력은 `outColor` (단일 타깃). MRT 패스는 `layout(location = N) out ...`을 사용하고 채널 순서는 아래 렌더 타깃 규칙을 따른다.
- 공통 varying: `vN` (월드 법선, 정규화됨), `vW` (월드 위치).

## 렌더 타깃 규칙 (R-002 결정)
### 채널과 기본 포맷
| 채널 | float 지원 시 | float 미지원 시 | 인코딩 |
|---|---|---|---|
| albedo | RGBA8 | RGBA8 | 선형 색, 8비트 |
| normal | RGBA16F | RGBA8 | float: 뷰 공간 법선 (xyz), w 미사용. 8비트: 옥타헤드럴 인코딩 |
| depth | R32F | RGBA8 | float: 뷰 공간 선형 깊이 (양수, 카메라 near~far). 8비트: 24비트 패킹 |
| objectId | RGBA8 | RGBA8 | uint32 리틀 엔디언 (r = 하위 바이트). 0은 배경 |
| materialId | RGBA8 | RGBA8 | uint32 리틀 엔디언. 0은 재질 없음 |

### 색상 공간
- Albedo와 최종 Beauty 출력은 선형 공간으로 계산하고, 화면 출력 직전에 감마를 적용한다. 현재 `basic.js`는 감마를 적용하지 않은 채 출력한다 (**REVIEW R-003 답변 참조**).
- Emission, Bloom 등 HDR 중간값은 float 지원 시 RGBA16F에서 처리한다.

### 노멀 좌표계
- 뷰 공간, 오른손 좌표계. 카메라는 -Z를 바라본다 (`lookAt` 규약과 일치).
- 옥타헤드럴 인코딩 사용 시 `[-1,1]` 범위를 `[0,1]`로 매핑해 저장한다.

### 깊이 표현
- float 지원 시 뷰 공간 선형 깊이를 저장한다 (양수, 카메라로부터의 거리).
- 비선형 깊이 버퍼는 사용하지 않는다. 외곽선과 안개 계산이 선형 깊이에 의존하기 때문이다.

### ID 인코딩
- objectId와 materialId는 정수로 저장한다. 0은 예약값이다.
- 셰이더에서는 `id / 255` 형태로 8비트씩 나누어 기록하고, 읽는 쪽에서 비트 연산으로 복원한다.
- 한 객체 ID가 2^32를 넘으면 안 된다.

### 렌더 타깃 계획과 폴백
- `planRenderTargets({maxDrawBuffers, floatTargets})`가 채널을 MRT 그룹으로 나눈다.
- MRT가 충분하면 한 번의 패스로 5채널을 모두 쓴다. 부족하면 그룹 단위로 패스를 나눈다.
- float 미지원이면 인코딩만 바꾸고, 패스 구조는 그대로 둔다.
- 이 계획은 GPU에서 값을 읽어 결정하며 코드에 고정하지 않는다.

### 수명 관리
- 렌더 타깃은 `createRenderTargets`가 소유한다. 생성한 쪽이 `dispose()`를 호출해야 한다.
- 캔버스 크기가 바뀔 때만 `resize()`로 재할당한다. 같은 크기면 아무 일도 하지 않는다.
- 재할당 시 이전 텍스처와 FBO는 즉시 삭제한다.
- 컨텍스트 손실 시 모든 렌더 타깃은 무효다. 현재는 복구를 구현하지 않았고 안내만 표시한다 (미구현 기록).

## 장면과 카메라
- `createNode`는 위치, Y축 회전, 스케일을 받아 로컬 행렬을 만들고, 부모가 있으면 `world = parent.world × local`로 계산한다.
- 카메라 투영: 원근, 시야각 0.6 rad, near 0.5, far 400. 4점/5점 투시와 카메라 앞 자르기는 아직 없다.

## 미구현 및 주의
- 실제 SKP 파싱은 아직 없다. 지원한다고 표기하지 않는다.
- 로더 연결 전까지는 테스트 도시만 그린다.
- 사용자 설정 기반 선화 두께는 구현 시 원근에 따른 자동 변화를 넣지 않는다 (SPEC 7장).
