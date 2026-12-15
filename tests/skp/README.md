# SKP 검증 하네스 (OpenSKP 1.9.0)

- `setup.sh`: OpenSKP 소스와 의존성 소스를 bare import로 묶는 셔틀 패키지를 만든다.
- `run.sh`: 파싱(Node) → 장면 구성(Node, 힙 1GB·120초 상한) → Chrome 오프라인 번들 → 비교.
- 실행: `OPENSKP_DIR=... DEPS_DIR=... ESBUILD=... sh tests/skp/run.sh`
- 결과 기준: `.build/node-summary.json`. 예산 초과 파일은 `status: budget_exceeded`로 기록되고 Chrome 비교에서 제외된다.
- 2026-12-15 결과: 파싱 112/112, 장면 111/112, Chrome 일치 111/111, 외부 요청 0, 페이지 오류 0.
- `.build/`와 `.deps/`는 커밋하지 않는다.
