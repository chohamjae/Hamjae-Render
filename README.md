# Hamjae-Render

**[독립 실행형 HTML 다운로드](https://github.com/chohamjae/Hamjae-Render/raw/refs/heads/main/dist/index.html)** · [사용법](studio/STATUS.md) · [호환성](COMPATIBILITY.md)

다운로드한 HTML 한 개를 WebGL2가 지원되는 Chrome 또는 Edge에서 여세요. **열기**로 SKP를 선택하거나 화면에 놓으면 됩니다. 작업을 마치기 전에 **파일 → 프로젝트 저장**으로 .hjr을 보관하세요. 재부팅으로 초기화되는 PC에서는 보존 가능한 위치에 저장하세요.

왼쪽 버튼으로 드래그하면 화면이 평행 이동합니다. 휠 버튼을 누른 채 드래그하면 회전합니다. 휠을 굴려 확대·축소하고 왼쪽 버튼을 짧게 눌러 면과 재질을 선택합니다.

![어안 투시와 1px 선화](docs/screenshots/studio/street-1px.png)

웹툰 전문 3D 배경 렌더링 프로그램. 에이블러(ABLUR)를 대체하는 것을 목표로 합니다.

## 선화와 대형 장면

- 외곽선과 내부선을 각각 1~7px로 설정합니다. 선을 끌 때는 불투명도를 0으로 설정하거나 해당 레이어를 숨기세요.
- 상단 **클린 펜** 메뉴에서 선 스타일을 바꿉니다. **선화 → 잔선 정리**로 정리 강도를 조절하세요. 기존 프로젝트에는 **스케치 · 기존**을 유지합니다.
- **정밀 제도**는 최대 235만 화소에서 픽셀당 네 번 샘플링합니다. **외곽선만**과 **선 없음**도 선택할 수 있습니다.
- **자동 경량화**는 큰 장면을 이동할 때만 간략하게 표시합니다. 멈추거나 내보내면 전체 형상을 사용합니다. [검증 내역](TEST_RESULTS.md)

[전선의 끊김과 가림 검사](studio/tests/strokes.py) · [실행 결과](TEST_RESULTS.md)

## 핵심 제약
- 최종 실행 파일은 **독립 실행형 HTML 1개** (`dist/index.html`). 설치, 관리자 권한, 로컬 서버, 인터넷 없이 Chrome/Edge에서 실행.
- 외부 CDN이나 API를 호출하지 않습니다. 라이선스 및 표준 네임스페이스에 포함된 주소는 실행 의존성이 없습니다.
- 워터마크 삽입 금지. 유료 API/라이브러리 사용 금지.
- 전체 요구사항은 [docs/SPEC.md](docs/SPEC.md) 참고.

## 빠른 시작 (개발자용)

Node 22.12 이상을 권장합니다. 첫 빌드는 `studio/package-lock.json`을 기준으로 개발 의존성을 설치하므로 npm 접근이 필요합니다. 배포 HTML은 오프라인에서 실행됩니다.

```bash
npm run test:unit   # 단위 테스트 (Node 22 이상, 외부 패키지 없음)
npm run build       # dist/index.html 생성
npm run test:e2e    # Playwright + Chrome 실행 검증 (dist/index.html 필요)
```
`test:e2e`는 Python 3와 `playwright` 패키지, 그리고 Chrome이 필요합니다. Chrome 경로는 `CHROME_PATH` 환경변수로 바꿀 수 있습니다.

## 통합 시험판 범위

- 실제 SKP, GLB, GLTF, OBJ, FBX 열기와 재질 편집. 형식별 지원 범위는 [검증표](studio/STATUS.md)를 확인하세요.
- 내장 장면 9개, 프리셋 20종, 외곽선과 내부선, 조명·그림자, 안개와 발광, 7개 투영 방식.
- 17개 렌더 패스, 9가지 합성 모드, 원고 오버레이, PNG·JPEG·ZIP·레이어 PSD 출력.
- 일부 SKP 항목 누락 및 반투명 망점이 남아 있습니다. 실제 Edge, 사지방 PC와 클립스튜디오에서의 동작은 미검증입니다.

`npm run build:skeleton`은 PR #1의 기반 코드 점검용입니다. 결과는 `dist/skeleton/index.html`에만 생성합니다.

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
