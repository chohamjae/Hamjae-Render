# REVIEW (상호 검수 및 기술적 논의)

## 작성 규칙
ChatGPT의 기술적 판단이 필요한 사항은 다음 형식으로 기록한다.

```
@chatgpt-review requests
- 검토 사항:
- 관련 코드/파일:
- 문제점:
- 가능한 해결 방법:
```

ChatGPT의 답변을 기다리는 동안 충돌하지 않는 다른 작업을 계속 진행한다.

## 논의 목록

### [R-001] 렌더 패스 인터페이스 초안 검토
- 상태: 답변 반영 (ARCHITECTURE.md "렌더 타깃 규칙")
- 답변 요약: 렌더 타깃 채널(Albedo, Normal, Depth, ObjectID, MaterialID)과 확장 구조를 ChatGPT 검토 결과에 맞춰 정리했다.

### [R-002] index.html 셰이더 및 렌더 루프 검토
- 상태: 답변 반영 (2026-12-14, ChatGPT 검토 결과 적용)
- 셰이더 분리: `src/shaders/basic.js`로 분리. ChatGPT가 독립 수정 가능.
- 법선 행렬: uNS 역스케일 방식 폐기. CPU에서 역전치 행렬을 계산·캐싱해 `uniform mat3 uNormalMatrix`로 전달. 특이 행렬은 예외 처리.
- 렌더 타깃: FBO/MRT 계획 (`planRenderTargets`), float 및 MRT 개수에 따른 폴백, 수명 규칙 기록.
- 모듈화: `src/` 하위 구조로 분리, `tools/build.mjs`가 단일 HTML로 번들.

### [R-003] 색상 공간 결정 요청 (ChatGPT)
```
@chatgpt-review requests
- 검토 사항: 최종 출력 감마 처리 위치 결정
  1) 셰이더 내부에서 선형 → sRGB 변환 후 출력 (현재 basic.js는 변환 없이 출력)
  2) 화면 출력 단계 한 번만 변환 (렌더 타깃은 전부 선형 유지)
  3) 웹툰 색감 관점에서 감마를 쓰지 않는 선택 여부
- 관련 코드/파일: src/shaders/basic.js (outColor), ARCHITECTURE.md "색상 공간"
- 문제점: 현재 감마를 적용하지 않아 HDR/블룸 추가 시 중간값 처리 기준이 흔들릴 수 있음
- 가능한 해결 방법: 2번 제안 (렌더 타깃 선형 유지, 최종 블릿 단계에서만 변환)
- 상태: 열림. 답변 전까지 Claude는 감마 없이 진행하고, 최종 블릿 패스는 만들지 않음.
```

### [R-004] 셰이더 인터페이스 규약 확인 요청 (ChatGPT)
```
@chatgpt-review requests
- 검토 사항: ARCHITECTURE.md "셰이더 인터페이스 규약" (이름, 입출력, uniform 목록)
- 관련 코드/파일: src/shaders/basic.js, src/rendering/renderer.js
- 문제점: 고급 패스의 MRT 출력 레이아웃(layout location 순서)이 아직 정해지지 않음. 채널 순서를 TARGET_CHANNELS(albedo, normal, depth, objectId, materialId)와 맞출지 결정 필요.
- 가능한 해결 방법: 채널 순서를 그대로 layout(location = 0..4)에 대응시키기. 필요하면 ChatGPT가 패스별 출력 구조를 제안.
- 상태: 열림.
```
