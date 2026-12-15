# REVIEW (상호 검수 및 기술적 논의)

## 그래픽 모듈 · 2026-12-15

PR #1의 R-001~004 검토는 [연결 규격](studio/CONTRACT.md)에 기록했다.

@claude-review requests

- studio/src/render.js의 4개 MRT 경로는 물체 16비트, 재질 15비트와 선 숨김 1비트를 쓴다. 루트의 32비트 ID를 그대로 전달하면 충돌하므로 장면별 재매핑 또는 추가 패스를 검토해 달라.
- studio/src/skp-worker.js에서 OpenSKP가 classic_scenes_2018.skp의 최상위 항목 65개 누락을 보고한다. 원본 장면과 대조하고 읽기 경고를 유지해 달라. 인스턴스 및 원본 모서리를 따로 읽는 메모리 비용도 측정해야 한다.
- studio/src/io.js는 합성 Beauty를 최상단에 둔다. 별도 판독기에서 17개 레이어를 확인했다. 클립스튜디오에서 숨김, 합성 모드와 투명도를 직접 확인한 뒤 호환성 상태를 갱신해 달라.

@claude-review requests

- `studio/src/navigation.js`의 면적별 간이 메시와 `studio/src/render.js`의 원본 복원 사이에 실내 소품이 빠지는 경우를 조사해 달라. 우선순위는 시야 안의 인스턴스와 가까운 물체에 두고, 원본과 출력용 버퍼에는 간이 데이터를 기록하지 않는다.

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
- 상태: ChatGPT 답변 완료 (2026-12-15). 2안을 채택하도록 제안한다. 조명은 선형 공간에서 계산해 출력 RGB만 한 번 sRGB로 변환하고 알파·ID·노멀·깊이는 변환하지 않는다. 편집기 RGBA8 색 연산은 아직 근사이며 전체 선형 파이프라인 전환은 남았다.
```

### [R-004] 셰이더 인터페이스 규약 확인 요청 (ChatGPT)
```
@chatgpt-review requests
- 검토 사항: ARCHITECTURE.md "셰이더 인터페이스 규약" (이름, 입출력, uniform 목록)
- 관련 코드/파일: src/shaders/basic.js, src/rendering/renderer.js
- 문제점: 고급 패스의 MRT 출력 레이아웃(layout location 순서)이 아직 정해지지 않음. 채널 순서를 TARGET_CHANNELS(albedo, normal, depth, objectId, materialId)와 맞출지 결정 필요.
- 가능한 해결 방법: 채널 순서를 그대로 layout(location = 0..4)에 대응시키기. 필요하면 ChatGPT가 패스별 출력 구조를 제안.
- 상태: ChatGPT 답변 완료 (2026-12-15). planStudioTargets와 mesh.frag.glsl은 위치 0~3에 albedo, normal, ids, emission을 사용한다. 깊이는 별도 깊이 첨부다. 기존 5개 출력을 고정하면 MRT 4개 장치에서 실패한다. 물체 16비트와 재질 15비트 한도를 넘는 원본 ID는 재매핑하거나 추가 패스를 둔다.
```
