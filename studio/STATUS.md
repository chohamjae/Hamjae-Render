# 햄재렌더 중간 인수인계 · 2026-12-15

[PR #2](https://github.com/chohamjae/Hamjae-Render/pull/2) · `chatgpt/webgl-studio` · 실행 소스 기준 `3c8b3b4`. 이 기록은 그래픽 편집기 빌드에만 해당한다. Claude의 [PR #1](https://github.com/chohamjae/Hamjae-Render/pull/1)과 루트 빌드는 별도로 유지했다.

## 18시 빌드 재개

개발 환경에서 PR #2 브랜치의 `studio` 폴더를 이용한다. Node 22.12 이상과 잠금 파일에 고정된 npm 패키지가 필요하다. 최초 개발 의존성 설치에는 패키지 접근이 필요하다.

```sh
cd studio
npm ci
npm run build
```

배포 대상은 `studio/dist/Hamjae-Render.html` 하나다. 테스트용 산출물은 버전 관리에서 제외했다. 8K 타일 출력 실험도 제외했다. 검증 빌드는 1,229,872바이트, SHA-256 `9dd0c07c29ca147a57d97c84ec5b4d68863e47742961a0786d68f539f5594a1b`였다. 사용자 PC에는 개발 도구가 필요 없다. WebGL2를 쓸 수 있는 브라우저에서 HTML을 직접 연다. 사용이 제한된 경우 정책을 바꾸지 않는다.

## 사용 순서

1. 상단 **열기**에서 SKP를 직접 선택하거나 파일을 화면에 놓는다. GLTF의 BIN이나 OBJ의 MTL, 외부 텍스처는 모델과 함께 선택한다. 다른 장면을 열기 전에 파일 메뉴에서 프로젝트를 저장한다.
2. 왼쪽 드래그로 회전하고 오른쪽 드래그로 평행 이동한다. 휠로 확대한다. 면을 클릭하고 재질 탭에서 색과 발광을 바꾼다.
3. 그래픽 프리셋을 선택하고 선화 탭에서 픽셀 단위 폭을 설정한다. 프리셋을 바꾸면 레이어 설정도 초기화된다. 렌더 레이어 눈 버튼은 표시 전환, 삼각형은 패스 단독 보기다.
4. 원고 탭에서 PNG·JPEG·WebP를 불러온다. 크기·위치·회전을 맞춘 뒤 잠근다. 원고와 가이드는 출력에서 제외된다.
5. **내보내기**에서 PNG·JPEG·레이어 PSD·17개 PNG ZIP을 선택한다. PSD 최상단 Beauty를 숨기면 하위 레이어를 편집할 수 있다. 톤 보정·피사계 심도는 Beauty에 반영되므로 하위 레이어만 합친 모습과 다를 수 있다.

![오프라인 편집기](../docs/screenshots/studio/editor.png)

## 검증 기록

ChatGPT Work가 Playwright와 Chromium 158.0.8127.0 소프트웨어 렌더링으로 검사했다. 브라우저 컨텍스트는 오프라인이며 파일 URL로 시작했다. 테스트 페이지에서 관측한 외부 HTTP(S) 요청과 콘솔 오류는 0건이었다. [최종 장면 재검사 기록](tests/scenes-chromium158.json)에 기록한 시간은 장면을 선택한 뒤 렌더 명령 제출까지이며 실기기 FPS로 환산할 수 없다.

| 검사 | 결과와 한계 |
|---|---|
| 장면과 프리셋 | 8개 자체 제작 장면 캡처, 20종 프리셋의 픽셀 해시 구별. 합성 모드 9개 전환. 색 정확도 기준 영상과의 대조는 남음 |
| 그림자·투시 | 평면의 그림자 간섭 무늬와 곡선 투시의 도로 무늬를 보정하고 재촬영. 7개 투영 전환과 화면 변화 확인. 가는 선의 계단 현상과 곡선 투시 가이드는 개선 필요 |
| 작업 흐름 | 카메라 드래그와 초기화, 실행 취소·다시 실행, 설정 검색, 원고 비율 및 잠금, 프리셋 및 내장 예제 프로젝트 재열기 통과 |
| 출력 | 세로 480×760 PNG의 알파 최솟값 0·최댓값 255, JPEG 판독. 360×240 ZIP에서 17개 서로 다른 RGBA 패스 확인 |
| PSD | psd-tools로 360×240, 17개 레이어, 외곽선 곱하기와 불투명도 161/255 확인. 클립스튜디오 실기 미검증 |
| 일반 모델 | Blender 4.3.2로 직접 제작한 두 물체를 OBJ+MTL, GLTF+BIN, GLB, FBX로 열어 각 972개 삼각형 확인. FBX cm 단위 보정 후 재확인 |
| 미검증 | Edge, 정식 Chrome과 사지방 GPU, WebGPU, 수백 MB 모델, 장시간 메모리 안정성, 고해상도 출력, 실제 원고 작업 전체 |

![연화동 거리, 도심, 야경, 교실, 서재, 골목, 호수, 성채](../docs/screenshots/studio/scenes.jpg)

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
python tests/verify.py --screens
blender -b --python tests/models.py -- /tmp/ham-models
python tests/verify.py --models /tmp/ham-models --fixtures /path/to/openskp/packages/typescript/tests/fixtures --screens
```

다음 작업은 두 PR의 렌더러 연결, 실기 검증, 고해상도 선화와 부분 투명도 개선이다. [모듈 규격과 PR #1 검토 답변](CONTRACT.md)을 먼저 확인한다.
