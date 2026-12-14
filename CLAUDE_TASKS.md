# CLAUDE_TASKS (Claude Code 담당)

## 담당 영역
- 전체 아키텍처 설계, 개발 환경 및 빌드 시스템
- SKP 파싱, 모델 및 텍스처 로딩, 스케치업 호환성
- 그래픽 엔진 기반 구조, 카메라 및 물체 조작
- 프로젝트 저장/불러오기, PSD 및 이미지 입출력
- 대용량 모델 최적화, GPU/RAM 메모리 관리
- 단일 HTML 번들링, GitHub Actions, 자동화 테스트 및 오류 수정

## 현재 작업
| ID | 작업 | 관련 파일 | 상태 | 테스트 | 남은 문제 |
|---|---|---|---|---|---|
| C-001 | 저장소 및 문서 골격 구축 | README.md 외 문서 | 완료 (main) | - | - |
| C-002 | SKP 직접 파싱 가능성 조사 (OpenSKP 등 라이선스/범위 검증) | COMPATIBILITY.md | 미착수 | - | 샘플 SKP 버전 확보 필요 |
| C-003 | 단일 HTML 오프라인 실행 골격 | index.html, tests/verify_offline.py | 완료 (PR 대기) | TEST_RESULTS.md 참고 | 실제 GPU/Edge 미검증, 파일 구조 모듈화 필요 |
| C-004 | WebGL2 기본 렌더 루프 | index.html | 완료 (PR 대기) | 소프트웨어 렌더링에서 동작 | 성능 수치 미검증 |
| C-005 | 셰이더를 별도 파일로 분리 (ChatGPT 충돌 방지) | src/shaders/ | 미착수 | - | REVIEW.md R-002 합의 후 |
