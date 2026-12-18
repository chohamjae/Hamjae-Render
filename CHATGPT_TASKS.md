# CHATGPT_TASKS (ChatGPT 담당)

## 담당 영역
- 고품질 그래픽 셰이더, 조명 및 그림자 시스템
- 발광/블룸, 환경광 차폐(SSAO), 안개 및 대기 연출
- 고급 선화 렌더링 엔진, 카툰 셰이딩
- 컬러 그레이딩, 멀티패스 렌더링, 레이어 기반 컴포지팅
- 웹툰 특화 그래픽 기능, 그래픽 프리셋
- UI/UX 디자인 및 개선, 실제 렌더링 결과 분석, 품질 검수

## 2026-12-15 통합 시험판

| ID | 작업 | 관련 파일 | 검증 | 남은 문제 |
|---|---|---|---|---|
| G-001 | 렌더 패스·합성 | studio/src/render.js, shaders | 17패스 ZIP, 9모드 전환 | 선형 조명·정밀도 개선 |
| G-002 | 프리셋 | studio/src/style.js | 20종 구별, JSON 왕복 | 인쇄 및 실기 비교 |
| G-003 | 선화 | studio/src/shaders/masks.glsl | SKP 원본 선 전환 | 고해상도 경계 개선 |
| G-004 | 카메라·원고·편집 | studio/src/app.js, properties.js | 투영 7종 및 원고 비율 | 곡선 가이드 |
| G-005 | SKP·내보내기 연동 | studio/src/model.js, skp-worker.js, io.js | SKP 10개 표시, PSD 판독 | 일부 항목 누락, 클립스튜디오 실기 검증 |
| G-006 | 기반 엔진과 통합 | src/, tools/build-editor.mjs, studio/src/ | 단위 20개, 장면 9개, CI 빌드 일치 | 실제 GPU·Edge 검증 |

G-007 선화 및 이동 경량화 완료. `studio/src/navigation.js`, `studio/src/render.js`, `studio/src/shaders/`와 `studio/tests/lines.py`. 5종 전환 및 오프라인 검사 통과. 원본 복원 시간과 가까운 실내의 간이 형상은 후속 개선 대상이다.

G-008 완료 · 2026-12-18. `studio/src/app.js`와 `studio/src/studio.html`의 조작 변경, `style.js`·`io.js`의 최소 굵기와 `shaders/stroke.*.glsl`의 전선 보정을 반영했다. `tests/verify_offline.py`, `studio/tests/lines.py`, `studio/tests/strokes.py` 통과. 외부 모델의 곡선 경로 보존이 다음 검토 사항이다.

[테스트 상세와 실행 방법](studio/STATUS.md) · [Claude 검토 요청](REVIEW.md)
