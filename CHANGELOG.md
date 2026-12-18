# CHANGELOG

2026-12-15 · [PR #2](studio/STATUS.md)에서 SKP 직접 로딩, 조명·선화, 17패스, 20개 프리셋, 7가지 투영, 한국어 편집기와 원고·PSD 연계를 중간 검증했다.

## [Unreleased]

### 2026-12-18 선화와 마우스

- 외곽선과 내부선의 최솟값을 1px로 맞췄다. 이전 프로젝트의 0px 선은 계속 숨긴다.
- 내장 거리 장면의 전선과 난간이 어안 구도에서 점선처럼 보이는 현상을 줄였다.
- 좌클릭 드래그는 평행 이동, 휠 버튼 드래그는 회전이다. 우클릭 이동과 왼쪽 클릭 선택, 휠 확대·축소는 그대로 사용할 수 있다.

### 2026-12-15 선화 및 대형 장면 개선

- 선 스타일 5종과 잔선 정리, 원본 모서리의 표면 가시성 판정, 정밀 제도 모드의 4표본 합성을 추가했다.
- SKP 원본 선을 인스턴스별로 묶고 태양 그림자를 재사용한다. 큰 장면은 이동 중에만 최대 11만 삼각형으로 미리 본다.
- 예전 프로젝트와 프리셋에는 기존 선화를 적용한다. 신규 장면의 기본 스타일은 클린 펜이다.

### 2026-12-15 통합 시험판 · PR #2

- 기본 단일 HTML 빌드를 편집기로 전환했다. PR #1의 GL 도구, 오비트, 형식 감지와 도시 블록을 연결했다.
- SKP 직접 읽기, 다섯 모델 형식, 원고 오버레이, 9개 장면, 20종 프리셋, 17개 패스, 프로젝트와 레이어 PSD 출력을 포함했다.
- 손상된 SKP 처리와 SKP 프로젝트 재열기 후 세로 PNG 비교를 추가했다. 확인한 제약은 COMPATIBILITY.md에 기록했다.

### 변경 (claude/skp-verification) · 검증과 제안만, 편집기 코드 변경 없음
- `tests/skp/`: OpenSKP 1.9.0을 Node와 오프라인 Chrome에서 비교하는 하네스, 배치 수 사전 검사(`budget.js`), 워커 단계별 비용 측정, `onProgress` 중단 시험. 고유 SKP 193개 결과.
- `tests/navigation/`: 이동 미리보기 실내 소품 누락 재현(합성 장면, 배포 HTML 사본 비교)과 카메라 반영 선택 제안(`view_budget.js`).
- `tests/psd/`, `tests/ids/`: 레이어 PSD 규격 검사, ID 패스 색 충돌 계산.
- REVIEW.md R-005·R-006, COMPATIBILITY.md, TEST_RESULTS.md, CLAUDE_TASKS.md 갱신.

### 변경 (claude/phase1-webgl2-skeleton)
- 단일 파일 `index.html`을 `src/` 모듈 구조로 분리하고, `tools/build.mjs`로 `dist/index.html` 단일 HTML을 생성.
- 셰이더를 `src/shaders/basic.js`로 분리 (R-002).
- 법선 행렬: 역배율(uNS) 방식 폐기, CPU 역전치 계산·캐싱, `uniform mat3 uNormalMatrix`, 특이 행렬 예외, 거울 반전 앞면 처리 (R-002).
- 렌더 타깃: 채널 계획(`planRenderTargets`), MRT/float 폴백, FBO 할당 및 수명 관리 (R-002).
- 장면: 중첩 구성 요소, 회전, 거울 반전을 노드 단위로 지원.
- 테스트 보완: 단위 테스트 17개 추가 (`node --test`), 브라우저 검증을 캔버스 영역 픽셀과 카메라 상태 직접 검증으로 교체, 실패 시 종료 코드 1, 두 프로필 실행.
- CI 워크플로 추가 (`.github/workflows/ci.yml`: 단위 테스트, 빌드, 아티팩트 업로드).
- ARCHITECTURE.md, README.md, TEST_RESULTS.md, HANDOFF.md, REVIEW.md(R-003, R-004), TASKS.md, CLAUDE_TASKS.md 갱신.

### 제거
- 루트 `index.html` (src/index.html 템플릿으로 대체).

### 추가 (claude/phase1-webgl2-skeleton, 이전 단계)
- 단일 HTML WebGL2 골격, 오프라인 검증 스크립트, 스크린샷.

### 추가 (main)
- 저장소 문서 골격과 프로젝트 명세 원문 `docs/SPEC.md`.
