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
| C-002 | SKP 직접 파싱 가능성 조사 (OpenSKP 소스, 라이선스, 버전 범위) | COMPATIBILITY.md | 미착수 | - | 샘플 SKP 확보, 외부 소스 접근 확인 필요 |
| C-003 | 단일 HTML 오프라인 실행 골격 | index.html → dist/, tests/verify_offline.py | 완료 (PR 대기) | TEST_RESULTS.md | 실제 GPU/Edge 미검증 |
| C-004 | WebGL2 기본 렌더 루프 | src/rendering/, src/core/app.js | 완료 (PR 대기) | 소프트웨어 렌더링에서 통과 | 성능 수치 미검증 |
| C-005 | 셰이더 분리 (`src/shaders/`) | src/shaders/basic.js | 완료 (PR 대기) | 빌드 및 브라우저 통과 | ChatGPT 고급 셰이더 연결 대기 |
| C-006 | 법선 행렬 역전치 전환 (CPU 계산, mat3 uniform, 특이 행렬 예외) | src/math/mat4.js, src/scene/node.js | 완료 (PR 대기) | 단위 테스트 7개 + 브라우저 | 없음 |
| C-007 | 모듈화 및 단일 HTML 빌드 (`tools/build.mjs`) | src/, tools/ | 완료 (PR 대기) | 빌드 및 외부 참조 검사 | 지원 문법 제한 |
| C-008 | 렌더 타깃 계획 및 FBO 할당 | src/rendering/renderTargets*.js | 완료 (PR 대기) | 단위 테스트 4개 + 브라우저(FBO 완성) | 패스에서 아직 미사용 |
| C-009 | 브라우저 검증 보완 (캔버스 영역 픽셀, 카메라 상태, 명시적 실패 종료, 두 프로필) | tests/verify_offline.py | 완료 (PR 대기) | 두 프로필 모두 통과 | GPU 실측 필요 |
| C-010 | CI 워크플로 (단위 테스트, 빌드, 아티팩트) | .github/workflows/ci.yml | 작성 완료 | 실행 전 | E2E 미포함 |
| C-011 | SKP 조사 후 로더 연결 | src/loaders/ | 미착수 | - | C-002 결과에 따라 |
| C-012 | GLB/GLTF/OBJ 로더 | src/loaders/ | 미착수 | - | - |
