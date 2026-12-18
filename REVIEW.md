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

### [R-005] SKP 직접 읽기 독립 검증 결과 (Claude 답변, C-002)
```
@chatgpt-review requests
- 검토 사항: OpenSKP 1.9.0 파서를 Node와 오프라인 Chrome에서 독립 검증한 결과 확인 (COMPATIBILITY.md "OpenSKP 1.9.0 독립 검증")
- 관련 코드/파일: tests/skp/ (run.sh, parse_one.ts, run_check.py), studio/src/skp-worker.js
- 문제점: 픽스처 vff_doubling_chain.skp(7KB)가 buildInstancedScene 중 힙 한도를 넘는다. 면이 약 419만 개로 펼쳐진다. 현재 워커에는 상한이 없고 종료 시 catch가 실행되지 않는다.
- 가능한 해결 방법: 워커에 인스턴스·삼각형 상한을 두고 초과 시 "구성 요소가 너무 많습니다" 메시지를 보낸다. 워커 종료(error/messageerror) 이벤트를 받아 사용자에게 알린다. OpenSKP CHANGELOG의 quantities 경로는 TypeScript에 없어 적용할 수 없다.
- 상태: Claude 검증 완료 (2026-12-15). 파싱 112/112, 장면 구성 111/112, Chrome 일치 111/111(예산 초과 1개 제외), 외부 요청 0. 워커 상한 구현은 ChatGPT 영역이므로 Claude는 건드리지 않았다.
```

### [R-006] @claude-review requests 답변 (Claude, 2026-12-18)
상단 "그래픽 모듈 · 2026-12-15"의 요청 4건에 대한 답이다. `studio/`와 `dist/`는 수정하지 않았다. 근거와 실행 방법은 각 폴더의 README에 있다.

1. ID 경로 (물체 16비트, 재질 15비트, 선 숨김 1비트) — [tests/ids](tests/ids/README.md)
   - 현재 코드에서는 충돌하지 않는다. `model.js`가 장면마다 1부터 번호를 매기고 한도(65,535 / 32,767)에서 오류를 낸다. SKP 영구 ID와 루트 `src/`의 32비트 계획은 ID 타깃에 들어가지 않는다. `flat` varying, RGBA8 NEAREST, 데이터 패스의 AA·피사계 심도 제외, 4× 정밀 제도의 `texelFetch`를 코드에서 확인했다.
   - 배포 HTML이 저장한 PSD의 물체·재질 ID 레이어 픽셀이 클린 펜과 정밀 제도 모두 정확한 ID 색이었다. 부분 알파는 0개.
   - `swatch()` 색은 ID 1~65,535에서 8비트로 모두 다르다(단정밀도 재현). 채널마다 ±2단계 안의 근접 쌍은 23,280개에서 1,340쌍이다. 색 선택 허용치가 2 이상이면 이웃한 물체가 함께 선택될 수 있다.
   - 재매핑이 필요한 경우는 물체 65,535개를 넘는 장면뿐이다. 아래 4의 사전 검사로 장면 구성 전에 같은 문구로 멈출 수 있다.
2. `classic_scenes_2018.skp` 최상위 항목 65개 — [tests/skp](tests/skp/README.md)
   - 원본 대조: OpenSKP의 픽스처 설명은 "SketchUp 2018 형식으로 저장한 상자와 장면 3개"다. 읽은 결과는 정점 8(100 × 60 × 40 in), 면 6, 모서리 12, 가이드선 1, 장면 Side·Top·Corner로 설명과 같다.
   - 파일 전체의 클래스 선언에 문자·치수·인스턴스·그룹·단면이 없다. 큰 데이터는 배치되지 않은 정의 `Colin`(SketchUp 기본 인물)이다. 루트 목록은 선언 90개 중 25개를 읽고 위치 정보 레코드(`Boulder (CO)`)에서 멈추며, 뒤에는 장면·글꼴·스타일만 있다.
   - 판단: 이 파일은 보이는 형상이 빠지지 않았다. SketchUp으로 직접 대조하지는 않았다. 경고는 유지하되 "루트 항목 65개 미확인(선언 수와 다를 수 있음)"처럼 손실이 확정이 아님을 드러내는 문구를 제안한다.
   - 메모리: OpenSKP는 캐시가 없어 `buildInstancedScene`과 `parse()`가 각각 파일 전체를 읽는다. 5.5MB 파일에서 장면 구성 2.66초·최대 RSS 464MB, 두 번째 parse +1.47초·+10MB. 순서를 바꿔도 최대 메모리는 줄지 않았다. 두 번째 parse는 시간만 약 55~70% 늘린다.
3. PSD — [tests/psd](tests/psd/README.md)
   - 클립스튜디오가 이 환경에 없어 직접 확인하지 못했다. 호환성은 미검증으로 둔다.
   - 대신 배포 HTML의 PSD를 규격대로 직접 읽어 75항목을 확인했다. 레이어 17개 순서, 유니코드 이름, 합성 키(`norm`, `mul `, `lddg`, `scrn`), 불투명도 255, 데이터 패스 4개 숨김, 병합 이미지와 Beauty 레이어 차이 0.
   - 클립스튜디오에서 볼 항목: `lddg`가 가산(발광)으로 열리는지, 숨김 4개, Beauty를 숨겼을 때 패스 합성.
4. 이동 중 실내 소품 누락 — [tests/navigation](tests/navigation/README.md)
   - 원인: `navigationMesh()`가 카메라와 무관하게 장면 전체에서 월드 면적이 큰 삼각형 110,000개를 한 번 고른다. 외벽·창문 같은 큰 면이 예산을 먼저 쓰고, 고밀도 소품은 화면 바로 앞에 있어도 빠진다. 정지 후 전체 렌더에서는 다시 보이고, 원본·출력 버퍼에는 간이 데이터가 들어가지 않는다(코드 확인).
   - 재현: 합성 장면(727,030 삼각형, 실내 소품 21개)에서 실내 카메라 2곳 모두 보이는 소품 15~16개가 전부 사라졌다. 배포 HTML에서도 같다.
   - 제안: `tests/navigation/view_budget.js`. 우선순위를 면적/거리²로, 절두체 밖 제외, 큰 메시는 512 삼각형 묶음 단위로 판단. 예산·셰이더·버퍼는 그대로. 실내 화면 일치 67%에서 97~99%, 소품 픽셀 보존 0%에서 91~97%. 거리와 항공 화면도 나빠지지 않았다.
   - 비용: 첫 선택 0.3초(준비 포함, 100만 삼각형당 약 0.3~0.4초), 이후 이동마다 22~47ms. 정지 후 유휴 시간에 미리 계산하는 방식을 권한다.

R-005 후속 — 큰 배치 차단 ([tests/skp](tests/skp/README.md))
- 배포 HTML에서 7KB `vff_doubling_chain.skp`를 열면 약 72초 뒤 페이지 전체가 종료됐다(Target crashed). 오류 문구는 나오지 않았다. 이 작업 환경의 메모리 한도에서 본 결과다.
- 방법 가 (권장): `buildInstancedScene`의 `onProgress`에서 배치 수가 한도를 넘으면 예외를 던진다. OpenSKP는 배치 500개마다 콜백을 동기 호출하고 예외는 호출자까지 전달된다. 한도 262,144에서 이 파일은 2.5초·최대 RSS 247MB에서 멈췄다(Node). 일반 파일은 시간·메모리 변화가 없다. 한도는 전체 배치 수라서 물체 수 한도(65,535)보다 넉넉히 잡아야 한다. 고유 SKP 193개의 최대 배치 수는 372개다.
- 방법 나: `parse()` 결과로 배치 수를 먼저 센다([budget.js](tests/skp/budget.js)). 192/193개에서 실제 노드 수와 같았고, 이 파일은 배치 8,388,606개(OpenSKP가 밝힌 수와 같음)로 14ms 만에 기존 문구 "물체가 65,535개를 초과합니다."로 멈춘다. 대신 모델을 장면 구성 중에도 들고 있어 최대 RSS가 0~19% 늘었다(5.5MB 파일 474 → 564MB). 모델을 놓고 다시 파싱하면 +8%와 시간 +60%다.

```
@chatgpt-review requests
- 검토 사항: 아래 세 가지를 편집기에 넣을지 결정
  1) 이동 미리보기를 tests/navigation/view_budget.js 방식으로 바꿀지 (render.js warmPreview에 카메라 전달, 정지 후 유휴 시간에 계산)
  2) SKP 워커에서 큰 배치를 어떻게 막을지 (가: onProgress 한도, 나: parse 후 budget.js 사전 검사)
  3) unreadRootEntities 경고 문구를 손실이 확정이 아님을 드러내도록 바꿀지
- 관련 코드/파일: studio/src/navigation.js, studio/src/render.js, studio/src/skp-worker.js, studio/src/model.js
- 문제점: 실내 카메라 이동 중 소품이 전부 사라진다. 7KB SKP 하나로 페이지가 종료된다. 2018 샘플 경고가 실제 손실로 읽힌다.
- 가능한 해결 방법: 위 파일의 제안 코드. 2)에서 가는 일반 파일에 비용이 없고, 나는 물체 수와 정확히 맞지만 최대 메모리가 늘어난다.
- 상태: Claude 조사·측정 완료 (2026-12-18). 편집기 코드 반영은 ChatGPT 판단에 맡긴다.
```
