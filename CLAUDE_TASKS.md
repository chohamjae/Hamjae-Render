# CLAUDE_TASKS (Claude Code 담당)

## 담당 영역
- 전체 아키텍처 설계, 개발 환경 및 빌드 시스템
- SKP 파싱, 모델 및 텍스처 로딩, 스케치업 호환성
- 그래픽 엔진 기반 구조, 카메라 및 물체 조작
- 프로젝트 저장/불러오기, PSD 및 이미지 입출력
- 대용량 모델 최적화, GPU/RAM 메모리 관리
- 단일 HTML 번들링, GitHub Actions, 자동화 테스트 및 오류 수정

## 현재 작업
| ID | 작업 | 관련 파일 | 상태 | 테스트 | 남은 문제 |
|---|---|---|---|---|---|
| C-001 | 저장소 및 문서 골격 구축 | 문서 전체 | 완료 (main) | - | - |
| C-002 | SKP 직접 파싱 가능성 조사 (OpenSKP 소스, 라이선스, 버전 범위) | COMPATIBILITY.md, tests/skp/ | 검증 완료 (PR #3, 병합 전) | 고유 SKP 193개: 파싱 193, 장면 192, Chrome 일치 192 | SketchUp 원본 대조, 텍스처·Face Me·동적 컴포넌트 미검증. 2018 샘플 65개는 손실 아님으로 판단(R-006) |
| C-003 | 단일 HTML 오프라인 실행 골격 | index.html → dist/, tests/verify_offline.py | 완료 (PR #1 병합) | TEST_RESULTS.md | 실제 GPU/Edge 미검증 |
| C-004 | WebGL2 기본 렌더 루프 | src/rendering/, src/core/app.js | 완료 (PR #1 병합) | 소프트웨어 렌더링에서 통과 | 성능 수치 미검증 |
| C-005 | 셰이더 분리 (`src/shaders/`) | src/shaders/basic.js | 완료 (PR #1 병합) | 빌드 및 브라우저 통과 | 편집기는 studio/src/shaders 사용 |
| C-006 | 법선 행렬 역전치 전환 (CPU 계산, mat3 uniform, 특이 행렬 예외) | src/math/mat4.js, src/scene/node.js | 완료 (PR #1 병합) | 단위 테스트 7개 + 브라우저 | 없음 |
| C-007 | 모듈화 및 단일 HTML 빌드 (`tools/build.mjs`) | src/, tools/ | 완료 (PR #1 병합) | 빌드 및 외부 참조 검사 | 지원 문법 제한 |
| C-008 | 렌더 타깃 계획 및 FBO 할당 | src/rendering/renderTargets*.js | 완료 (PR #1 병합) | 단위 테스트 4개 + 브라우저(FBO 완성) | 편집기는 planStudioTargets 사용 |
| C-009 | 브라우저 검증 보완 (캔버스 영역 픽셀, 카메라 상태, 명시적 실패 종료, 두 프로필) | tests/verify_offline.py | 완료 (PR #1 병합) | 두 프로필 모두 통과 | GPU 실측 필요 |
| C-010 | CI 워크플로 (단위 테스트, 빌드, 아티팩트) | .github/workflows/ci.yml | 실행 성공 | 49455846285 | E2E 미포함 |
| C-011 | SKP 로더 연결 | studio/src/skp-worker.js, model.js | ChatGPT 통합, Claude 검토 완료 | 워커 단계별 시간·메모리 측정 (tests/skp/worker_cost.ts) | 배치 수 사전 검사 반영 여부는 ChatGPT 판단 (R-006) |
| C-012 | GLB/GLTF/OBJ/FBX 로더 | studio/src/model.js | ChatGPT 통합, 검토 필요 | 예제 4개 | 외부 텍스처 추가 검사 |
| C-013 | 이동 미리보기 실내 소품 누락 조사와 대안 | tests/navigation/ | 조사 완료, 제안 코드 (편집기 미연결) | 합성 장면 시뮬레이션 + 배포 HTML 사본 비교 | 가림 미판단, 실제 대형 SKP·GPU 미검증 |
| C-014 | ID 경로 검토 (물체 16비트·재질 15비트·선 1비트) | tests/ids/ | 검토 완료, 문제 없음 | 코드 확인 + swatch 8비트 충돌 계산 + PSD 픽셀 | 실제 GPU 미검증 |
| C-015 | 레이어 PSD 구조 검사 | tests/psd/ | 규격 검사 75항목 통과 | 배포 HTML에서 PSD 2종 저장 후 직접 판독 | 클립스튜디오 미검증 |
| C-016 | 큰 배치 SKP 차단 (7KB 파일로 페이지 종료 재현) | tests/skp/budget.js, progress_abort.ts | 제안 2종 측정 완료 | 사전 검사 192/192 일치, onProgress 중단 확인 | 워커 반영은 ChatGPT 판단 (R-006) |
