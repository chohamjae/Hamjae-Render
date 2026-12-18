# 햄재렌더 통합 시험판 · 2026-12-18

[PR #1](https://github.com/chohamjae/Hamjae-Render/pull/1) 기반 엔진과 [PR #2](https://github.com/chohamjae/Hamjae-Render/pull/2)의 편집기를 합쳤다. [통합 검증 결과](../TEST_RESULTS.md)에서 최신 기록을 확인할 수 있다.

## 빌드와 실행

저장소 루트에서 `npm run build`를 실행한다. 개발 환경은 Node 22.12 이상을 권장한다. 처음에는 npm 패키지 접근이 필요하다. 사용자에게 전달할 파일은 `dist/index.html` 하나다. WebGL2를 사용할 수 있는 브라우저에서 직접 연다. 관리 정책은 변경하지 않는다.

## 선 선택 및 조작

상단에서 스케치 · 기존, 클린 펜, 정밀 제도, 외곽선만, 선 없음을 선택한다. 선화 탭에서 잔선 정리를 바꿀 수 있다. 카메라를 자주 옮길 때는 자동 경량화와 클린 펜을 사용한다. 필요한 구도를 잡은 뒤 정밀 제도로 전환한다. 예전 .hjr과 프리셋 파일은 기존 스타일을 유지한다. 자세한 제한과 측정 조건은 [최신 결과](../TEST_RESULTS.md)를 참조한다.

## 사용 순서

1. 상단 **열기**에서 SKP를 직접 선택하거나 파일을 화면에 놓는다. GLTF의 BIN이나 OBJ의 MTL, 외부 텍스처는 모델과 함께 선택한다. 다른 장면을 열기 전에 파일 메뉴에서 프로젝트를 저장한다.
2. 왼쪽이나 오른쪽 버튼을 누른 채 드래그해 평행 이동한다. 휠 버튼을 누른 채 드래그해 회전하고 휠을 굴려 확대·축소한다. 왼쪽 버튼으로 면을 클릭하고 재질 탭에서 색과 발광을 바꾼다.
3. 그래픽 프리셋을 선택하고 선화 탭에서 선 굵기를 1~7px로 설정한다. 예전 파일에서 1px 미만인 선은 1px로 올리고, 0px로 숨긴 선은 불투명도 0으로 유지한다. 프리셋을 바꾸면 레이어 설정도 초기화된다. 렌더 레이어 눈 버튼은 표시 전환, 삼각형은 패스 단독 보기다.
4. 원고 탭에서 PNG·JPEG·WebP를 불러온다. 크기·위치·회전을 맞춘 뒤 잠근다. 원고와 가이드는 출력에서 제외된다.
5. **내보내기**에서 PNG·JPEG·레이어 PSD·17개 PNG ZIP을 선택한다. PSD 최상단 Beauty를 숨기면 하위 레이어를 편집할 수 있다. 톤 보정·피사계 심도는 Beauty에 반영되므로 하위 레이어만 합친 모습과 다를 수 있다.

![오프라인 편집기](../docs/screenshots/studio/street-1px.png)

## 검증 기록

ChatGPT Work가 Playwright와 Chromium 158.0.8127.0 소프트웨어 렌더링으로 검사했다. 브라우저 컨텍스트는 오프라인이며 파일 URL로 시작했다. 테스트 페이지에서 관측한 외부 HTTP(S) 요청과 콘솔 오류는 0건이었다. [통합 검사 기록](tests/integrated-chromium158.json)에 기록한 시간은 장면을 선택한 뒤 렌더 명령 제출까지이며 실기기 FPS로 환산할 수 없다.

| 검사 | 결과와 한계 |
|---|---|
| 장면과 프리셋 | 9개 자체 제작 장면 캡처, 20종 프리셋의 픽셀 해시 구별. 합성 모드 9개 전환. 색 정확도 기준 영상과의 대조는 남음 |
| 그림자·투시 | 평면의 그림자 간섭 무늬와 곡선 투시의 도로 무늬를 보정하고 재촬영. 7개 투영 전환과 화면 변화 확인. 가는 선의 계단 현상과 곡선 투시 가이드는 개선 필요 |
| 작업 흐름 | 카메라 드래그와 초기화, 실행 취소·다시 실행, 설정 검색, 원고 비율 및 잠금, 프리셋 및 내장 예제 프로젝트 재열기 통과 |
| 출력 | 세로 480×760 PNG의 알파 최솟값 0·최댓값 255, JPEG 판독. 360×240 ZIP에서 17개 서로 다른 RGBA 패스 확인 |
| PSD | psd-tools로 360×240, 17개 레이어, 외곽선 곱하기와 불투명도 161/255 확인. 클립스튜디오 실기 미검증 |
| 일반 모델 | Blender 4.3.2로 직접 제작한 두 물체를 OBJ+MTL, GLTF+BIN, GLB, FBX로 열어 각 972개 삼각형 확인. FBX cm 단위 보정 후 재확인 |
| 미검증 | Edge, 정식 Chrome과 사지방 GPU, WebGPU, 수백 MB 모델, 장시간 메모리 안정성, 고해상도 출력, 실제 원고 작업 전체 |

![연화동 거리, 도심, 야경, 교실, 서재, 골목, 호수, 성채](../docs/screenshots/studio/scenes.jpg)

![엔진 도시 블록](../docs/screenshots/studio/city-block.png)

## SKP 직접 로딩

OpenSKP 1.9.0을 번들 내부 Worker에서 실행한다. [공개 검증 파일의 고정 리비전](https://github.com/iamahsanmehmood/openskp/tree/233f2f23980d72338d351b92b1744e5966d16782/packages)에서 10개를 직접 열고 화면을 확인했다. 아래 버전은 파서가 반환한 헤더 값이다. 개별 샘플의 표시 성공만 의미한다.

| 파일 | 헤더 | 물체 수 | 비고 |
|---|---|---:|---|
| capilla_quiroz_v17.skp | 17.0.18899 | 4 | 텍스처 표시 |
| garden_studio_su2017.skp | 17.0.1 | 99 | C++ 테스트 자료 |
| classic_scenes_2018.skp | 18.0.1 | 1 | 저장 구도 전환 확인. 최상위 항목 65개 누락 경고 |
| gondola_v20.skp | 20.1.235 | 81 | 원본 모서리 전환에 따른 픽셀 변화 확인 |
| openskptestcube_1_2023.skp | 23.1.315 | 2 | 형상 표시 |
| sdk_scene_instance_paint_2021.skp | 25.0.575 | 5 | 재질 표시 |
| Untitled.skp | 25.0.575 | 43 | 형상 표시 |
| instanced_hidden_vff.skp | 25.0.575 | 7 | 숨김 인스턴스 포함 |
| instance_textured_paint_2021.skp | 25.0.575 | 6 | 텍스처 표시 |
| coedge_orientation_regression.skp | 26.1.194 | 274 | 5,501,514바이트, 294,099삼각형 |

정점·법선·UV·그룹 변환·반복 배치·태그와 숨김을 읽지만 원본과 전수 대조하지 않았다. 개별 면의 숨김 상태 복구, 모든 저장 장면 속성, 투영 텍스처, Face Me 방향은 추가 검증 대상이다. 동적 속성은 데이터로만 읽는다. 반투명은 픽셀 분산 방식으로 망점이 보일 수 있다. 화면 밖과 선만 있는 모델, 얇은 끝선의 누락을 추가 검증한다. 파싱과 인스턴스 생성이 파일을 두 번 읽는 비용을 줄여야 한다.

## 다시 검사하기

Python에 playwright, Pillow, psd-tools를 준비한다. Playwright 기본 Chromium 또는 CHROME_BIN으로 지정한 브라우저를 사용한다. Blender와 공개 자료는 해당 모델 검증 때만 필요하다. 원본 모델은 재배포하지 않는다.

```sh
cd studio
python tests/verify.py --screens
blender -b --python tests/models.py -- /tmp/ham-models
python tests/verify.py --models /tmp/ham-models --fixtures /path/to/openskp/packages/typescript/tests/fixtures --screens
```

다음 작업은 누락된 SKP 데이터 조사, 실기 검증, 고해상도 선화와 부분 투명도 개선이다. [모듈 규격과 PR #1 검토 답변](CONTRACT.md)을 먼저 확인한다.
