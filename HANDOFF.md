# HANDOFF (작업 인수인계)

**2026-12-15 중간 저장** · 18시 작업은 chatgpt/webgl-studio의 [studio 빌드와 검증 기록](studio/STATUS.md)에서 재개한다. Claude PR #1과의 통합은 남아 있다. 아래는 루트 작업 이력이다.

## 현재 상태
- 저장소 생성 및 문서 골격 완료 (main 브랜치 초기 커밋).
- 실제 렌더링 코드는 아직 없음.

## 다음 작업자가 할 일
1. Claude: C-002 SKP 파싱 라이브러리 조사 → 라이선스, 지원 버전, 브라우저 호환성 기록 (COMPATIBILITY.md).
2. Claude: C-003 단일 HTML 오프라인 실행 스켈레톤 작성 후 실제 브라우저(Playwright)로 검증.
3. ChatGPT: 작업 시작 전 이 문서와 ARCHITECTURE.md를 읽고, `chatgpt/` 브랜치에서 G-001~G-003 진행.

## 브랜치 현황
- main: 문서 골격
- 작업 브랜치: 아직 없음

## 충돌 위험 작업
- ARCHITECTURE.md의 모듈 인터페이스는 양측이 함께 확정해야 하므로 PR로만 변경.
