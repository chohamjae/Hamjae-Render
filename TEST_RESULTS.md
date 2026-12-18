# TEST_RESULTS

## 2026-12-18 · 1px 선화와 마우스 조작

ChatGPT가 `6434dc2`의 배포본을 Chromium 158 SwiftShader에서 로컬 파일로 실행했다. 파일 크기 1,253,937바이트. SHA-256 `5c06e76adaff49756a1a4b8efc9c24464b892457ade7a23b88de56a8f924dd58`. [실제 편집기](docs/screenshots/studio/street-1px.png) · [전체 검사 기록](studio/tests/pixel-ink-chromium158.json).

- `npm test` 통과. 단위 20개, 정적 6개, 오프라인 브라우저 16개. 좌·우 드래그의 대상 이동량이 같고 휠 버튼 드래그 시 대상과 거리는 고정됐다. 가로 120px 드래그 시 yaw 변화는 −0.6000rad였다. 왼쪽 클릭 선택, 휠 클릭 선택 유지와 휠 확대·축소를 검사했다.
- `python3 studio/tests/lines.py` 통과. 슬라이더와 숫자 입력 하한 1px, 실행 취소, 0px 선 숨김, 스타일 5종과 투명 PNG, 경량 이동과 복원을 검사했다.
- `python3 studio/tests/strokes.py`로 연화동 거리의 업무동을 숨기고 187° 어안으로 1373×745 외곽선 PNG를 내보냈다. 먼 전선 세 가닥에서 각각 64열씩, 투영 위치와 위아래 한 픽셀의 알파가 모두 0인 열을 셌다. `d62f91f`에서 클린 펜 104/192, 정밀 제도 48/192였다. 수정본과 ZIP에서 추출한 파일은 각각 0/192였다. 전선 표시 전후에 신호등이 가린 영역이 같은지, 노출된 영역이 다른지도 검사했다. 이전 버전은 `--baseline --html <이전 HTML>`로 측정한다.
- `studio/tests/verify.py`에서 내장 장면 9개, 프리셋 20종, 투영 7종, 일반 모델 형식 4개, 공개 SKP 10개, ZIP 패스 17개 및 PSD 17개 레이어를 확인했다. 재실행 후 프로젝트의 800×1280 PNG가 일치했다. 외부 요청과 콘솔 오류는 없었다. 공개 SKP 2018 샘플의 기존 누락 65개는 남아 있다.
- 별도 개발 빌드에서 비공개 SKP의 838만 삼각형을 검사했다. 왼쪽 이동 중 11만 삼각형, 정지 후 전체 형상으로 복원됐다. 사용자 모델과 캡처 파일은 저장소에서 제외했다. 모든 모델의 가는 선, 실제 GPU와 Edge는 미검증이다.

## 2026-12-15 · 선화 및 대형 장면 업데이트

실행 소스 `c73cb35`, 배포 파일 `658b4fd`. SHA-256 `f8b9ec379653d7829a253765361b24152f453f2eaa037582ee7c6d6d948b7f14`. [실제 화면](docs/screenshots/studio/precision-editor.png)과 [회귀 검사](studio/tests/lines-chromium158.json)를 기록했다.

- `npm test` 통과. 단위 20개, 정적 6개, 오프라인 브라우저 12개. `python3 studio/tests/lines.py`로 스타일 5종, 드롭다운 연동, 구형 프리셋, 실행 취소, PNG 크기와 선 알파, 드래그·휠과 정지 복원을 확인했다.
- 전체 검사에서 내장 장면 9개, 프리셋 20종, 투영 7종, ZIP 패스 17개, PSD 레이어 17개, 일반 형식 4개와 공개 SKP 10개를 확인했다. 중간 빌드에서 한 번 발생한 프로젝트 복구 전후 PNG 차이는 최종 빌드의 단독 및 전체 재검사에서 재현되지 않았다. 800×1280 RGBA가 동일했다. 외부 요청과 콘솔 오류는 0건이었다.
- 별도 비공개 SKP 13.0.1 테스트에서 23,280개 물체와 8,383,391개 삼각형을 읽었다. Chromium 158 SwiftShader에서 1373×722 화면에 매번 6×2픽셀씩 이동하고 프레임 제출 후 한 픽셀을 동기 판독했다. 기존 5회는 2827, 2849, 3113, 2219, 2675ms였다. 최종 자동 경량 미리보기는 43, 22, 24, 24, 21ms였다. 중앙값은 2827ms에서 24ms였다. 별도 부하가 겹친 실행은 59ms였다.
- 이동 시 11만 삼각형과 2회 그리기로 간소화한다. 정지 시 838만 삼각형과 2,751회 그리기로 복원하는 데 약 1.43초가 걸렸다. 원본 선 그리기는 17,243회에서 738회가 됐다. 위 수치는 이동 중 미리보기만 비교한 것으로, 같은 품질의 전체 렌더 속도나 실제 PC의 FPS를 뜻하지 않는다. 원본 파일과 해당 장면 출력은 저장소에서 제외했다.

## 2026-12-15 · PR #1 및 #2 통합 빌드

검증은 ChatGPT가 담당했다. `29c1719` 소스로 빌드한 `dist/index.html`과 [GitHub Actions의 d4b1032 빌드](https://github.com/chohamjae/Hamjae-Render/actions/runs/49455846285)에서 추출한 `index.html`을 직접 비교했다. 크기는 1,235,465바이트이며 SHA-256은 `a70f6ee7570e136915ea2d7b9ba5583882878a7737513248a74f5404c8c20851`로 동일했다.

- 루트 `npm test`가 Node 24.24.0에서 단위 테스트 20개와 정적 검사 6개, Chromium 기본 프로필 검사 12개를 통과했다. 카메라 yaw 변화량은 −0.6, 픽셀 차이는 97.4%였다. 손상된 SKP 거부 시 기존 장면을 유지했다.
- [오프라인 전체 검사](studio/tests/integrated-chromium158.json)에서 Chromium 158.0.8127.0, SwiftShader, 로컬 파일로 실행했다. 외부 요청, 콘솔 오류와 페이지 예외가 없었다. 내장 장면 9개, 20개 프리셋, 투영 7개, 원고 및 프로젝트 편집을 확인했다.
- [샘플별 결과](studio/STATUS.md)와 같이 실제 SKP 10개와 Blender 모델 4개를 열었다. 2018 샘플의 65개 항목 누락은 남았다. [프로젝트 재검사](studio/tests/roundtrip-chromium158.json)에서는 텍스처가 있는 SKP의 원본 바이트 보존 및 새로고침 후 .hjr만으로 복구한 800×1280 PNG의 RGBA 픽셀 일치를 확인했다.
- 480×760 투명 PNG, JPEG, 17개 서로 다른 패스 ZIP, 360×240 PSD 17개 레이어를 읽었다. psd-tools에서 외곽선 곱하기, 불투명도 161/255, 최상위 Beauty를 검사했다. 클립스튜디오 실기, 실제 GPU·Edge·사지방 PC는 미검증이다.
- 실제 화면은 [편집기](docs/screenshots/studio/integrated.png)와 [Claude 도시 블록](docs/screenshots/studio/city-block.png)에 기록했다. [재현 절차](studio/STATUS.md)를 참고한다.

모든 결과는 **소프트웨어 렌더링**(SwiftShader/llvmpipe) 기준입니다. 실제 GPU나 사지방 PC에서 작동한다고 간주하지 않습니다.

## 2026-12-14 · claude/phase1-webgl2-skeleton

### 실행 명령
```bash
npm run test:unit   # 단위 테스트 17개
npm run build       # dist/index.html 31.5 KB, 모듈 15개
python3 tests/verify_offline.py dist/index.html docs/screenshots/phase1-skeleton.png
```

### 단위 테스트 (Node 22.23.5, `node --test`)
| 영역 | 테스트 | 결과 |
|---|---|---|
| 행렬 곱셈, 단위 행렬 | 1 | 통과 |
| 법선 행렬: 비균등 스케일 기준값 (0.5, 1, 0) | 1 | 통과 |
| 법선이 변환된 접선에 수직 유지 | 1 | 통과 |
| 회전 포함 200개 무작위 변환 vs 독립 역행렬(가우스-조던) | 1 | 통과 |
| 거울 반전 (det < 0) 법선 및 `mirrored` 플래그 | 1 | 통과 |
| 중첩 구성 요소 월드 행렬과 법선 행렬 | 1 | 통과 |
| 특이 행렬 예외 처리 | 1 | 통과 |
| lookAt 눈 위치 원점 변환 | 1 | 통과 |
| 렌더 타깃 계획: MRT 8, float 지원 | 1 | 통과 |
| 렌더 타깃 계획: MRT 4, 그룹 분할 | 1 | 통과 |
| 렌더 타깃 계획: float 미지원, 8비트 대체 인코딩 | 1 | 통과 |
| 렌더 타깃 계획: 잘못된 MAX_DRAW_BUFFERS 예외 | 1 | 통과 |
| 카메라 드래그 회전 변화량, pitch 제한, 줌 제한, 눈 위치 | 4 | 통과 |
| 테스트 도시: 시드 결정성, 중첩 및 거울 반전 포함 | 1 | 통과 |

### 브라우저 검증 (Playwright + Google Chrome, 두 프로필)
| 항목 | default | swiftshader | 비고 |
|---|---|---|---|
| 정적: 외부 script/link/URL/import 없음, 단일 HTML | 통과 | 통과 | `dist/index.html` 검사 |
| WebGL2 컨텍스트 생성 | 통과 | 통과 | 두 프로필 모두 llvmpipe |
| 셰이더 컴파일/링크 오류 없음, 상태 running | 통과 | 통과 | |
| 렌더 타깃 FBO 완성 (그룹 1개) | 통과 | 통과 | 이 환경은 MAX_DRAW_BUFFERS가 5 이상이라 그룹 1개 |
| 장면 오브젝트 202개 로드 | 통과 | 통과 | 건물 + 옥상 장식 + 거울 표지판 |
| 캔버스 실제 픽셀: 서로 다른 색 1,497개 이상 | 통과 | 통과 | 3D 캔버스 요소만 캡처 후 디코딩 |
| 드래그 후 yaw 변화 -0.6000 (기대 -0.6000) | 통과 | 통과 | 카메라 상태 직접 검증 |
| 드래그 후 3D 캔버스 픽셀 변화 83.5% | 통과 | 통과 | 페이지 전체 아님 |
| 휠 줌으로 거리 변화 (32.0 → 43.2) | 통과 | 통과 | |
| SKP 선택 시 미구현 안내 | 통과 | 통과 | 파싱하지 않음 |
| 페이지가 보낸 외부 네트워크 요청 0건 | 통과 | 통과 | 라우트로 차단 후 집계 |
| 콘솔 오류 및 페이지 예외 0건 | 통과 | 통과 | |

**주의**: 이 샌드박스에는 GPU가 없어서 `default` 프로필도 llvmpipe로 렌더링됐습니다. 두 프로필의 결과가 같은 이유입니다. 실제 GPU 기본 드라이버에서의 결과는 아직 없습니다.

### 실패 및 미확인 항목
- **실제 GPU**(사지방 PC 포함): 미검증. FPS 14~19는 소프트웨어 렌더링 수치입니다.
- **Edge**: 미검증.
- **WebGPU**: 미검증. 현재 코드는 WebGL2만 사용합니다.
- **헤드리스 Chrome의 백그라운드 요청**: `accounts.google.com` 요청이 프록시에서 차단되는 로그가 보입니다. 이는 브라우저 백그라운드 트래픽이며 페이지가 보낸 요청이 아닙니다. 페이지 기준 외부 요청은 0건입니다.
- **컨텍스트 손실 복구**: 미구현. 손실 시 새로고침을 안내합니다.
- **CI (GitHub Actions)**: `.github/workflows/ci.yml`은 단위 테스트와 빌드만 실행합니다. 아직 실행되지 않았습니다. E2E는 CI 설정이 필요해서 아직 포함하지 않았습니다.
- **SKP 로딩, 텍스처/재질, 저장 장면, 선화, 멀티패스, PSD/PNG 출력, 프로젝트 저장**: 미구현이므로 테스트 대상 아님.

### 이전 기록
- 2026-12-14 PR #1 초기 골격: 단일 파일 `index.html`에서 검증. 이번 결과로 대체됨. 당시 캔버스 픽셀 샘플은 WebGL 버퍼 특성상 신뢰할 수 없어서 제거했습니다.

## 2026-12-18 · Claude 검증 (REVIEW.md R-006)

대상: `main`의 `dist/index.html`(SHA-256 `f8b9ec379653d7829a253765361b24152f453f2eaa037582ee7c6d6d948b7f14`, 2026-12-15 기록과 같음)과 OpenSKP HEAD `992df76`. 실행 환경: Node 22.23.5, Google Chrome 헤드리스(SwiftShader), CPU 2코어. `studio/`와 `dist/`는 수정하지 않았다.

| 항목 | 명령 | 결과 |
|---|---|---|
| SKP 193개 Node·Chrome 비교 | `FIXTURES=... sh tests/skp/run.sh` | 파싱 193/193, 장면 192/193, Chrome 일치 192/192, 외부 요청 0, 페이지 오류 0 |
| 배치 수 사전 검사 | `sh tests/skp/budget_run.sh` | 192/192 실제 노드 수와 일치, doubling chain 8,388,606 |
| 워커 단계별 비용 | `node --expose-gc .build/worker_cost.mjs` | 5.5MB: 장면 2.66초·RSS 464MB, 두 번째 parse +1.47초 |
| 큰 배치 차단 | `node .build/progress_abort.mjs` | 한도 262,144에서 2.5초·247MB 중단, 일반 파일 변화 없음 |
| 배포 HTML에서 doubling chain | Playwright | 약 72초 뒤 페이지 종료, 오류 문구 없음 |
| 이동 미리보기 소품 | `node tests/navigation/simulate.mjs`, `python3 tests/navigation/run_app.py` | 실내 소품 15~16개 전부 누락 재현, 제안 방식 0개 |
| PSD 구조 | `python3 tests/psd/check_psd.py` | 75/75 통과 |
| ID 색 충돌 | `python3 tests/ids/swatch_collisions.py` | 1~65,535 충돌 0 |
| 단위 테스트 | `npm run test:unit` | 20/20 통과 |

실패 및 미확인: 실제 GPU, Edge, 클립스튜디오, SketchUp 원본 대조, 실제 대형 SKP에서의 이동 미리보기.
