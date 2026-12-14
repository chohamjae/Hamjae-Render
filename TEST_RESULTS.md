# TEST_RESULTS

## 2026-12-14 · claude/phase1-webgl2-skeleton

대상: `index.html` (단일 HTML, 외부 의존성 없음)
도구: Playwright (Python) + Google Chrome 헤드리스, ANGLE/SwiftShader(llvmpipe) 소프트웨어 렌더링
스크립트: `tests/verify_offline.py` (`python3 tests/verify_offline.py <html경로> <스크린샷경로>`)

| 항목 | 결과 | 비고 |
|---|---|---|
| HTML 파일 직접 실행 (file://) | 통과 | 서버 없이 로드 |
| WebGL2 컨텍스트 생성 | 통과 | |
| 셰이더 컴파일/링크 | 통과 | 오류 메시지 미표시 |
| 콘솔 오류 | 없음 | |
| 페이지의 외부 네트워크 요청 | 0건 | 모든 요청을 가로채 확인 |
| 드래그 카메라 조작 | 통과 | 드래그 전후 화면 변화 확인 |
| 미지원 형식 파일 선택 처리 | 통과 | 파싱하지 않고 안내만 표시 |
| 스크린샷 | `docs/screenshots/phase1-skeleton.png` | 도시 블록 154개 오브젝트 |

### 실패 및 미확인 항목
- **성능**: 소프트웨어 렌더링에서 FPS 9~16. 실제 GPU 환경 수치가 아님.
- **오프라인 실행의 한계**: 헤드리스 Chrome 자체가 `accounts.google.com`으로 보낸 요청은 프록시에서 차단됐다. 이는 브라우저 백그라운드 트래픽이며 페이지가 보낸 요청이 아니다. 그래도 페이지 단위 검증으로만 확인된 사항이다.
- **Edge**: 미검증.
- **실제 GPU 환경(사지방 PC 사양)**: 미검증.
- **WebGPU 환경**: 미검증 (현재 코드는 WebGL2만 사용).
- **SKP 로딩, 텍스처/재질, 저장 장면, 선화, 멀티패스, PSD/PNG 출력, 프로젝트 저장**: 아직 구현되지 않아 테스트 대상 아님.
