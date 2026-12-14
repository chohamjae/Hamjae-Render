# HANDOFF (작업 인수인계)

## 현재 상태
- `main`: 문서 골격 (커밋 `fda5c9d`).
- `claude/phase1-webgl2-skeleton`: 단일 HTML WebGL2 골격 `index.html`, 오프라인 검증 스크립트, 스크린샷. PR 전 상태.
- 실제 SKP 파싱은 아직 없음. 지원한다고 표기하지 않음.

## 검증된 것 (TEST_RESULTS.md 참고)
- 단일 HTML이 file://로 열리고 WebGL2로 렌더링됨.
- 외부 네트워크 요청 없이 동작 (페이지 기준).
- 콘솔 오류 없음, 카메라 드래그 동작.

## 검증되지 않은 것
- 실제 GPU, Edge, WebGPU, SKP 파싱 전부.

## 다음 작업자가 할 일
1. Claude: C-002 SKP 파싱 라이브러리 조사 (OpenSKP 등 라이선스, SKP 버전 범위, 브라우저 호환성). 샘플 SKP 확보 필요.
   - 네트워크 제약: 이 세션에서 외부 사이트 접근은 허용 목록에 있는 호스트만 가능. 라이브러리 소스는 GitHub/npm/pip 경로로 받아야 할 수 있음. 막히면 사용자에게 파일 첨부 요청.
2. Claude: 모델 로더(GLB/GLTF/OBJ) 연결 → `index.html` 구조를 모듈로 분리하는 작업은 ARCHITECTURE.md 인터페이스 합의 후 진행.
3. ChatGPT: `chatgpt/` 브랜치에서 G-001~G-003. 특히 `index.html`의 셰이더(VS/FS)와 렌더 루프를 검토하고, 선화/멀티패스 확장 지점을 제안.

## 충돌 위험
- `index.html`은 현재 단일 파일이라 두 AI가 동시에 수정하면 충돌이 큼. 다음 단계에서 모듈 분리 전까지는 셰이더 작업은 별도 파일(`src/shaders/`)로 옮겨서 진행할 것을 제안 (REVIEW.md R-002 참고).
