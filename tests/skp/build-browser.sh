#!/bin/sh
# Chrome 검증용 단일 HTML(오프라인) 생성. 검사 대상 파서를 IIFE로 묶는다.
# node:fs/path는 파일 입출력 함수에서만 쓰이고 바이트 입력 경로는 쓰지 않으므로 외부 처리한다.
set -e
ROOT=$(cd "$(dirname "$0")" && pwd)
ESBUILD=${ESBUILD:-npx --yes esbuild}
cd "$ROOT"
NODE_PATH="$ROOT/.deps/node_modules" $ESBUILD browser-entry.ts --bundle --platform=browser --format=iife --minify \
  --external:fs --external:path --log-level=warning --outfile=.build/skp-browser.js \
  --resolve-extensions=.ts,.js,.mjs
{
  echo '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>openskp offline check</title></head><body><script>'
  cat .build/skp-browser.js
  echo '</script></body></html>'
} > .build/skp-offline.html
echo "built $ROOT/.build/skp-offline.html"
