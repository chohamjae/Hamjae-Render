#!/bin/sh
# OpenSKP 검증 환경 준비.
# 고정된 OpenSKP 소스(packages/typescript)와 의존성 소스(fflate, earcut, flatbuffers)를
# esbuild가 bare import로 해석할 수 있도록 얇은 셔틀 패키지를 만든다.
# 사용법: OPENSKP_DIR=/path/to/openskp DEPS_DIR=/path/with/fflate-earcut-flatbuffers sh tests/skp/setup.sh
set -e
: "${OPENSKP_DIR:?OpenSKP 저장소 경로를 지정하세요}"
: "${DEPS_DIR:?fflate, earcut, flatbuffers 소스 디렉터리를 지정하세요}"
ROOT=$(cd "$(dirname "$0")" && pwd)
N="$ROOT/.deps/node_modules"
mkdir -p "$N/openskp" "$N/fflate" "$N/earcut" "$N/flatbuffers"

printf '{"name":"openskp","main":"index.ts"}\n' > "$N/openskp/package.json"
printf "export * from '%s/packages/typescript/src/index.ts';\n" "$OPENSKP_DIR" > "$N/openskp/index.ts"

printf '{"name":"fflate","main":"index.ts"}\n' > "$N/fflate/package.json"
printf "export * from '%s/fflate/src/index.ts';\n" "$DEPS_DIR" > "$N/fflate/index.ts"

printf '{"name":"earcut","main":"index.js"}\n' > "$N/earcut/package.json"
printf "export { default } from '%s/earcut/src/earcut.js';\n" "$DEPS_DIR" > "$N/earcut/index.js"

printf '{"name":"flatbuffers","main":"index.ts"}\n' > "$N/flatbuffers/package.json"
printf "export * from '%s/flatbuffers/ts/flatbuffers.ts';\n" "$DEPS_DIR" > "$N/flatbuffers/index.ts"

echo "셔틀 패키지 준비 완료: $N"
