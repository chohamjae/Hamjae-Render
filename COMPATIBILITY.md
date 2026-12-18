# COMPATIBILITY (브라우저 및 SKP 호환성)

[실제 샘플별 버전과 결과](studio/STATUS.md) · [검증 로그](studio/tests/integrated-chromium158.json)

## 브라우저
| 환경 | 상태 | 비고 |
|---|---|---|
| Chromium 158 (통합 HTML, 오프라인) | 통과 | 소프트웨어 WebGL2, 외부 요청과 콘솔 오류 0건 |
| Chrome (PR #1 골격, 헤드리스, SwiftShader/llvmpipe 소프트웨어 렌더링) | 통과 | 페이지 단위 검증. 실제 GPU 아님 |
| Chrome (실제 GPU) | 미검증 | |
| Edge (WebGL2) | 미검증 | |
| 사지방 PC 환경 | 미검증 | 관리자 권한 제한, 재부팅 초기화 조건 |
| WebGPU | 미검증 | 선택적 사용, 강제 아님. 현재 미사용 |

### WebGL2

RGBA8 색상 타깃 네 개와 DEPTH_COMPONENT24가 필요하다. 브라우저 정책과 GPU 제한을 변경하지 않는다. 현재 한 프레임은 940만 화소 이하, PSD는 메모리 보호를 위해 320만 화소 이하로 제한한다. 실제 허용 크기는 GPU와 메모리에 따라 낮아질 수 있다.

## SKP 직접 읽기

OpenSKP 1.9.0을 MIT 라이선스와 함께 HTML에 내장했다. `studio/src/skp-worker.js`가 파일 바이트를 처리하고 `studio/src/model.js`가 원본 모서리, 인스턴스, 재질, 텍스처, UV와 카메라를 연결한다. 헤더 17·18·20·23·25·26 계열의 공개 샘플 10개를 열었다. 같은 버전의 모든 파일을 보장하지 않는다.

- `classic_scenes_2018.skp`는 최상위 항목 65개가 누락된다. `gondola_v20.skp`는 원본 선을 켜고 끌 때 화면 변화를 확인했다.
- 반복·숨김·태그와 장면 설정의 원본 일치 여부, 투영 텍스처, Face Me와 개별 면 숨김은 추가 확인이 필요하다. 동적 속성은 데이터로만 읽는다. 반투명은 픽셀 분산 방식으로 망점이 보일 수 있다.
- 물체 65,535개, 재질 32,767개 한도가 있다. 대형 모델의 메모리 사용량은 미검증이다.

추가로 13.0.1 헤더의 비공개 SKP 한 건을 열어 선화와 이동을 확인했다. 원본과 세부 데이터를 전수 대조하지 않았다. 경량 이동은 일반 원근 및 직교에서 작동한다. 곡선 투시와 어안은 원본을 사용한다. 경량 화면에서는 작은 면과 텍스처·그림자가 생략될 수 있다.

## 기타 형식

Blender로 만든 장면을 OBJ+MTL, GLTF+BIN, GLB, FBX로 열었다. 별도 리소스는 함께 선택한다. 네 형식에서 각각 972개 삼각형을 확인했다. 별도 판독기로 PSD 17개 레이어를 확인했다. 클립스튜디오 호환성은 미검증이다.

### OpenSKP 1.9.0 독립 검증 (Claude, 2026-12-15)

`tests/skp/run.sh`로 OpenSKP 저장소의 픽스처 112개를 검증했다. 고정 소스는 `iamahsanmehmood/openskp` HEAD `992df76`의 `packages/typescript`이다. 검증한 것은 파싱 결과와 장면 구성이 Node와 오프라인 Chrome에서 같은지다. SketchUp 원본과의 기하 일치는 검증하지 않았다.

- 파싱(`parseSkp`): 112/112 성공. 헤더 버전 범위는 3.0.1부터 27.0.267까지다.
- 장면 구성(`buildScene`, 힙 1GB·파일당 120초 상한): 111개 성공, 1개 예산 초과.
- Chrome 비교: 111개 요약이 Node와 완전히 일치했다(버전, 정의, 재질, 면, 모서리, 메시, 삼각형). 외부 요청 0건, 페이지 오류 0건.
- 예산 초과: `vff_doubling_chain.skp`(7KB). 정의 19~39가 바로 아래 정의를 두 번씩 배치해 면이 약 419만 개(2^22)로 펼쳐진다. `buildScene`과 `buildInstancedScene` 둘 다 힙 한도를 넘어 종료한다. 이 파일은 비교에서 제외했다.
- 큐브 샘플 `openskptestcube_1_2023.skp`: 면 12개, 삼각형 24개로 저장된 면 법선과 루프에서 계산한 법선이 일치했다.
- 확인하지 않은 것: 텍스처, Face Me, 동적 컴포넌트, 숨겨진 면, 대형 모델 메모리, 실제 GPU 렌더링.
- 라이선스: OpenSKP MIT(역공학 프로젝트, 사용 여부는 사용자가 판단), fflate MIT, earcut ISC, flatbuffers Apache-2.0.
- 주의: OpenSKP CHANGELOG는 같은 파일을 `quantities` API로 밀리초 안에 처리한다고 적는다. 이 API는 Python 패키지에만 있고 TypeScript에는 없다. 이 주장은 검증하지 않았다.
- `studio/src/skp-worker.js`는 `buildInstancedScene`을 호출한다. 이 파일을 열면 워커가 메모리 한도로 종료될 수 있으며, 그 경우 `catch`가 실행되지 않아 오류 메시지가 나오지 않을 수 있다. 워커에 확장 상한과 종료 감시를 넣는 것을 제안한다.

### Claude 추가 검증 (2026-12-18)

- SKP: OpenSKP 저장소의 고유 SKP 193개(내용 기준 중복 제거)로 넓혔다. 파싱 193/193, 장면 구성 192/193, Chrome 오프라인 요약 192/192 일치, 외부 요청 0건. 헤더 주 버전 3~8, 13~20, 23~27. [tests/skp](tests/skp/README.md)
- `classic_scenes_2018.skp`의 최상위 항목 65개 경고: 픽스처 설명(상자와 장면 3개)과 읽은 결과가 같고, 파일에 문자·치수·인스턴스·그룹 클래스가 없다. 이 파일은 보이는 형상이 빠지지 않은 것으로 판단한다. SketchUp 직접 대조는 하지 않았다.
- 7KB `vff_doubling_chain.skp`를 배포 HTML에서 열면 페이지 전체가 종료된다(이 환경의 메모리 한도, 약 72초). 막는 방법 두 가지를 측정해 REVIEW.md R-006에 적었다.
- 레이어 PSD: 규격대로 직접 읽은 구조 검사 75항목 통과(레이어 17개, 이름, 합성 키, 불투명도, 숨김, 병합 이미지, ID 색). 클립스튜디오에서 여는 결과는 미검증이다. [tests/psd](tests/psd/README.md)
- 물체·재질 ID 패스: 저장한 PSD의 ID 픽셀이 모두 정확한 ID 색이었다. ID 1~65,535의 8비트 색은 모두 다르다. [tests/ids](tests/ids/README.md)
- 이동 중 경량 미리보기는 카메라와 무관하게 큰 면부터 고르므로 실내 카메라에서 소품이 사라질 수 있다(합성 장면에서 재현). 정지 후 전체 렌더와 출력에는 영향이 없다. [tests/navigation](tests/navigation/README.md)
