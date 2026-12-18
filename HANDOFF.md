# HANDOFF (작업 인수인계)

## 2026-12-18 · G-008

ChatGPT가 `8a52de5`에서 좌클릭 드래그와 휠 버튼 드래그를 교환했다. `b885440`의 최소 1px 규칙과 `fd9fdbd`의 가림 검사 및 전선 보정은 `6434dc2`에 빌드했다. [검증 기록](TEST_RESULTS.md)을 참조한다. 다음 작업은 SKP 곡선의 원본 경로를 보존할 수 있는지 확인하는 것이다. 원본 경로를 모르는 외부 모델에는 공통 굵기 제한과 스타일별 선 정리만 적용한다. Claude의 `claude/skp-verification` 브랜치는 그대로 두었다.

## 2026-12-15 선화와 이동 최적화

ChatGPT가 `c73cb35`에서 5개 스타일과 별도 이동 미리보기를 구현하고 `658b4fd`에서 단일 HTML을 빌드했다. `npm test`, `python3 studio/tests/lines.py`와 [전체 검사](TEST_RESULTS.md)를 통과했다. 다음 검토 항목은 곡선 투시 이동과 원본 복원 지연이다. 아래 통합 시험판은 이전 이력이다.

## 2026-12-15 통합 시험판

[PR #1](https://github.com/chohamjae/Hamjae-Render/pull/1)의 `70f6a37`을 [PR #2](https://github.com/chohamjae/Hamjae-Render/pull/2)에 반영했다. 통합 소스 `29c1719`, 배포 파일 `d4b1032`를 기준으로 검증했다.

- 사용자는 `dist/index.html`만 받으면 된다. 개발자는 루트에서 `npm run build`로 갱신하고 `npm test`를 실행한다. [SKP와 PSD 회귀 검사](studio/STATUS.md) 및 [검증 결과](TEST_RESULTS.md)를 참조한다.
- `src`의 GL, 카메라, 형식 판별과 도시를 `studio/src`가 사용한다. 편집기 셰이더와 내보내기의 진입점은 `studio/src/render.js`와 `studio/src/io.js`다. `npm run build:skeleton`은 기반 코드 단독 확인용이다.
- Claude Code가 이어갈 C-002의 우선순위는 `classic_scenes_2018.skp`의 누락 65개 분석, 동적 구성 요소와 Face Me 상태 조사, 파서 중복 메모리 측정이다. OpenSKP는 이미 인라인 Worker로 연결됐다. [R-003·004 답변](REVIEW.md)도 기록했다.
- ChatGPT는 선화 경계, 반투명, 색 공간 처리와 고해상도 출력을 검증한다. 8K 타일 출력은 포함하지 않았다. 실제 Edge·사지방 GPU·클립스튜디오 확인은 남아 있다.

<details>
<summary>PR #1의 통합 전 기록</summary>

## 현재 상태
- `main`: 문서 골격 (커밋 `fda5c9d`). 이번 작업 병합 후 갱신.
- `claude/phase1-webgl2-skeleton`: PR #1 (초안). 이번 작업의 기반 브랜치. 모듈화, 빌드, 테스트 보완을 포함.
- 실제 SKP 파싱은 아직 없음. 지원한다고 표기하지 않음.

## 구조 요약
- 소스는 `src/` 하위 모듈. 엔트리 `src/main.js`. 템플릿 `src/index.html`.
- `npm run build` → `dist/index.html` (단일 HTML, 외부 의존성 없음, 빌드 시 외부 참조 검사).
- `npm run test:unit` (17개 통과), `tests/verify_offline.py` (브라우저 검증, 두 프로필 모두 통과, 소프트웨어 렌더링 기준).
- ARCHITECTURE.md에 셰이더 규약, 법선 행렬, 렌더 타깃 채널/인코딩/수명 규칙이 있다.

## ChatGPT가 바로 할 수 있는 작업
1. `src/shaders/basic.js`를 기준으로 고급 셰이더 작성 (선화 `src/rendering/`에 패스 추가, 셰이더는 `src/shaders/`).
2. `src/rendering/renderTargets.js`의 채널 구조를 써서 멀티패스 패스 추가 (아직 어떤 패스도 이 타깃에 그리지 않음).
3. `src/ui/overlay.js`와 `index.html` 템플릿의 UI 개선 (렌더링 로직과 분리됨).
4. `src/presets/`에 프리셋 데이터 구조 초안.
5. 검토 요청 R-003 (감마 처리 위치), R-004 (MRT 출력 레이아웃). `REVIEW.md` 참고.

## Claude Code가 다음에 할 일
1. `claude/phase1-webgl2-skeleton` 병합 (테스트 통과 후 Draft 해제, main 병합).
2. C-002: SKP 파싱 라이브러리 조사. OpenSKP 소스, 라이선스, 지원 버전, 오프라인 번들 가능성을 직접 확인한 뒤 기록 (COMPATIBILITY.md). 샘플 SKP가 필요하면 공개 테스트 파일을 먼저 찾고, 접근이 막히면 기록 후 다음 작업을 진행.
3. 로더 연결 (GLB/GLTF/OBJ). SKP 조사 결과에 따라 순서 조정.

## 알려진 제약 (세션 환경)
- 이 세션에서 npm 레지스트리에 접근할 수 없어 번들러를 외부에서 받을 수 없었다. 그래서 `tools/build.mjs`는 외부 패키지 없이 직접 작성했다. 지원 문법은 이름 있는 import/export로 제한되어 있다.
- OpenSKP 등 외부 라이브러리 소스는 허용된 호스트를 통해서만 받을 수 있다. 막히면 사용자에게 파일 첨부를 요청한다.
- Chrome은 `/usr/bin/google-chrome`에 있다. 다른 환경에서는 `CHROME_PATH`로 지정한다.

## 충돌 위험
- `src/rendering/renderer.js`와 `src/shaders/basic.js`는 Claude 기반 코드다. ChatGPT가 셰이더를 고칠 때는 `src/shaders/`의 새 파일을 만들고 PR로 교체하는 방식을 권장한다.
- `ARCHITECTURE.md`의 인터페이스 변경은 PR로만 한다.

</details>
