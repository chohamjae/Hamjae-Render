# Hamjae-Render

**그래픽 편집기 중간본** · [PR #2의 별도 빌드와 사용법](studio/STATUS.md) · [실제 렌더링 화면](docs/screenshots/studio/editor.png). 아래 루트 빌드와 별도로 관리한다.

웹툰 전문 3D 배경 렌더링 프로그램. 에이블러(ABLUR)를 대체하는 것을 목표로 합니다.

## 핵심 제약
- 최종 실행 파일은 **독립 실행형 HTML 1개** (`dist/index.html`). 설치, 관리자 권한, 로컬 서버, 인터넷 없이 Chrome/Edge에서 실행.
- 외부 CDN, 외부 스크립트, 외부 URL 없음. 빌드 단계에서 검사해 실패 처리.
- 워터마크 삽입 금지. 유료 API/라이브러리 사용 금지.
- 전체 요구사항은 [docs/SPEC.md](docs/SPEC.md) 참고.

## 빠른 시작 (개발자용)
```bash
npm run test:unit   # 단위 테스트 (Node 22 이상, 외부 패키지 없음)
npm run build       # dist/index.html 생성
npm run test:e2e    # Playwright + Chrome 실행 검증 (dist/index.html 필요)
```
`test:e2e`는 Python 3와 `playwright` 패키지, 그리고 Chrome이 필요합니다. Chrome 경로는 `CHROME_PATH` 환경변수로 바꿀 수 있습니다.

## 현재 구현 범위
- WebGL2 렌더링 골격, 오비트 카메라(드래그 회전, 휠 줌)
- 법선 행렬(역전치), 중첩 구성 요소, 거울 반전 처리
- 렌더 타깃 계획 및 FBO 할당 (패스에서 아직 미사용)
- 파일 형식 감지 및 안내 (파싱 없음)

**아직 구현하지 않은 것**: SKP 파싱, GLB/GLTF/OBJ/FBX 로더, 재질/텍스처, 그림자, 선화, 멀티패스, PSD/PNG 출력, 프로젝트 저장.

## 문서
| 파일 | 용도 |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | 구조, 모듈 인터페이스, 셰이더 규약, 렌더 타깃 규칙 |
| [TASKS.md](TASKS.md) | 전체 기능별 개발 현황 |
| [CLAUDE_TASKS.md](CLAUDE_TASKS.md) | Claude Code 담당 작업 |
| [CHATGPT_TASKS.md](CHATGPT_TASKS.md) | ChatGPT 담당 작업 |
| [HANDOFF.md](HANDOFF.md) | 작업 인수인계 |
| [REVIEW.md](REVIEW.md) | 상호 검수 및 기술적 논의 |
| [CHANGELOG.md](CHANGELOG.md) | 변경 이력 |
| [TEST_RESULTS.md](TEST_RESULTS.md) | 실제 실행 및 테스트 결과 |
| [COMPATIBILITY.md](COMPATIBILITY.md) | 브라우저 및 SKP 호환성 |

## 협업 규칙 요약
- `main`: 안정 통합 브랜치. 강제 푸시 금지.
- `claude/<기능>`: Claude Code 작업 브랜치. `chatgpt/<기능>`: ChatGPT 작업 브랜치.
- 작업 시작 전 최신 커밋, 열린 PR, 상대방 작업 현황 확인.
- 변경은 기능 단위 커밋 후 PR로 통합. 테스트 통과 전에는 완료 처리하지 않음.
- ChatGPT 기술 판단 요청은 `@chatgpt-review requests` 형식으로 REVIEW.md에 기록.
