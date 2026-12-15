# ARCHITECTURE

[그래픽 모듈 규격 및 R-001~004 답변](studio/CONTRACT.md) · PR #2는 studio/src 전용 압축 MRT 경로를 사용한다.

## 개요
단일 HTML로 번들되는 WebGL2 기반 렌더러. WebGPU는 지원 환경에서만 선택적으로 사용하며 강제하지 않는다.

## 모듈 구성 (SPEC 15장)
| 모듈 | 담당 | 상태 |
|---|---|---|
| 모델 로더 (GLB/GLTF/OBJ/FBX) | Claude | 예정 |
| SKP 파서 | Claude | 검증 예정 (1단계) |
| 장면 관리자 | Claude | 예정 |
| 재질 관리자 | Claude | 예정 |
| 카메라 관리자 | Claude | 예정 |
| 조명 관리자 | Claude / ChatGPT | 예정 |
| 렌더링 코어 | Claude | 예정 |
| 셰이더 시스템 | ChatGPT | 예정 |
| 선화 렌더러 | ChatGPT | 예정 |
| 후처리 시스템 | ChatGPT | 예정 |
| 멀티패스 렌더러 | ChatGPT | 예정 |
| 컴포지팅 시스템 | ChatGPT | 예정 |
| 이미지 및 PSD 내보내기 | Claude | 예정 |
| 프로젝트 저장 시스템 | Claude | 예정 |
| 사용자 인터페이스 | ChatGPT (렌더링/UI 로직 분리) | 예정 |
| 성능 관리자 | Claude | 예정 |

## 모듈 인터페이스
구현 시작 시 각 모듈의 입력/출력 타입, 이벤트, 렌더 패스 데이터 구조를 여기에 확정한다.

### 렌더 패스 인터페이스 (초안)
- 입력: 장면 상태, 카메라, 조명, 재질 ID 버퍼
- 출력: 패스별 렌더 타깃 (Beauty, Albedo, Outline, ..., Background)
- 셰이더/후처리는 패스 단위 플러그인으로 등록 가능해야 함

### 프리셋 데이터 구조 (초안)
- 조명, 그림자, 안개, 발광, 색온도, 톤, 선화 설정을 묶은 단일 JSON 객체
- ChatGPT가 독립적으로 프리셋을 제작할 수 있도록 스키마를 공개

## 빌드
- 개발 소스는 여러 파일로 구성 가능
- 최종 산출물은 단일 HTML (GitHub Actions에서 생성, dist/ 및 GitHub Releases 배포)
