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
| C-002 | SKP 직접 파싱 가능성 조사 (OpenSKP 소스, 라이선스, 버전 범위) | COMPATIBILITY.md | 후속 검토 | 공개 샘플 10개 | 2018 샘플 65개 항목 누락 분석 |
| C-003 | 단일 HTML 오프라인 실행 골격 | index.html → dist/, tests/verify_offline.py | 완료 (PR #1 병합) | TEST_RESULTS.md | 실제 GPU/Edge 미검증 |
| C-004 | WebGL2 기본 렌더 루프 | src/rendering/, src/core/app.js | 완료 (PR #1 병합) | 소프트웨어 렌더링에서 통과 | 성능 수치 미검증 |
| C-005 | 셰이더 분리 (`src/shaders/`) | src/shaders/basic.js | 완료 (PR #1 병합) | 빌드 및 브라우저 통과 | 편집기는 studio/src/shaders 사용 |
| C-006 | 법선 행렬 역전치 전환 (CPU 계산, mat3 uniform, 특이 행렬 예외) | src/math/mat4.js, src/scene/node.js | 완료 (PR #1 병합) | 단위 테스트 7개 + 브라우저 | 없음 |
| C-007 | 모듈화 및 단일 HTML 빌드 (`tools/build.mjs`) | src/, tools/ | 완료 (PR #1 병합) | 빌드 및 외부 참조 검사 | 지원 문법 제한 |
| C-008 | 렌더 타깃 계획 및 FBO 할당 | src/rendering/renderTargets*.js | 완료 (PR #1 병합) | 단위 테스트 4개 + 브라우저(FBO 완성) | 편집기는 planStudioTargets 사용 |
| C-009 | 브라우저 검증 보완 (캔버스 영역 픽셀, 카메라 상태, 명시적 실패 종료, 두 프로필) | tests/verify_offline.py | 완료 (PR #1 병합) | 두 프로필 모두 통과 | GPU 실측 필요 |
| C-010 | CI 워크플로 (단위 테스트, 빌드, 아티팩트) | .github/workflows/ci.yml | 실행 성공 | 49455846285 | E2E 미포함 |
| C-011 | SKP 로더 연결 | studio/src/skp-worker.js, model.js | ChatGPT 통합, 검토 필요 | 실제 SKP·프로젝트 왕복 | C-002 및 메모리 검토 |
| C-012 | GLB/GLTF/OBJ/FBX 로더 | studio/src/model.js | ChatGPT 통합, 검토 필요 | 예제 4개 | 외부 텍스처 추가 검사 |
