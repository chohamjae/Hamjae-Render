#!/bin/sh
# 전체 검증: 셔틀 준비 → 파일별 파싱(Node) → 파일별 장면 빌드(상한 있음) → Chrome 오프라인 비교.
# 장면 빌드는 힙 1GB, 파일당 120초 상한. 상한을 넘으면 "budget_exceeded"로 기록하고 Chrome 비교에서 제외한다.
# 필요: OPENSKP_DIR, DEPS_DIR (setup.sh 참고), Python playwright, Chrome(CHROME_PATH), esbuild(ESBUILD)
set -e
ROOT=$(cd "$(dirname "$0")" && pwd)
FIX=${FIXTURES:-$OPENSKP_DIR/packages/typescript/tests/fixtures}
ESBUILD=${ESBUILD:-npx --yes esbuild}
sh "$ROOT/setup.sh"
mkdir -p "$ROOT/.build"
NODE_PATH="$ROOT/.deps/node_modules" $ESBUILD "$ROOT/parse_one.ts" --bundle --platform=node --format=esm \
  --outfile="$ROOT/.build/parse_one.mjs" --log-level=warning
: > "$ROOT/.build/parse-lines.jsonl"
: > "$ROOT/.build/scene-lines.jsonl"
for f in "$FIX"/*.skp; do
  name=$(basename "$f")
  printf '%s\t%s\n' "$name" "$(node "$ROOT/.build/parse_one.mjs" "$f")" >> "$ROOT/.build/parse-lines.jsonl"
  # 장면 빌드: 상한 초과(OOM·시간 초과)는 프로세스가 비정상 종료하므로 종료 코드로 판정한다.
  set +e
  line=$(timeout 120 node --max-old-space-size=1024 "$ROOT/.build/parse_one.mjs" "$f" --scene 2>/dev/null)
  code=$?
  set -e
  if [ $code -eq 0 ] && [ -n "$line" ]; then
    printf '%s\t%s\n' "$name" "$line" >> "$ROOT/.build/scene-lines.jsonl"
  else
    reason=$([ $code -eq 124 ] && echo "timeout_120s" || echo "heap_or_crash_exit_$code")
    printf '%s\t{"status":"budget_exceeded","reason":"%s"}\n' "$name" "$reason" >> "$ROOT/.build/scene-lines.jsonl"
  fi
done
python3 -c "
import json,pathlib
b='$ROOT/.build'
parse={}; scene={}
for l in pathlib.Path(b+'/parse-lines.jsonl').read_text().splitlines():
    n,js=l.split('\t',1); parse[n]=json.loads(js)
for l in pathlib.Path(b+'/scene-lines.jsonl').read_text().splitlines():
    n,js=l.split('\t',1); scene[n]=json.loads(js)
out={}
for n in parse:
    out[n]={**parse[n], **({k:v for k,v in scene.get(n,{}).items()})}
pathlib.Path(b+'/node-summary.json').write_text(json.dumps(out,ensure_ascii=False,indent=1))
ok=sum(1 for v in out.values() if 'error' not in v and v.get('status')!='budget_exceeded')
bud=[n for n,v in out.items() if v.get('status')=='budget_exceeded']
print('node parse:', sum(1 for v in parse.values() if 'error' not in v), '/', len(parse), 'ok')
print('node scene ok:', ok, '  budget_exceeded:', bud)
"
sh "$ROOT/build-browser.sh"
python3 "$ROOT/run_check.py" "$FIX" "$ROOT/.build/node-summary.json"
