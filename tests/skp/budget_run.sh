#!/bin/sh
# 모든 픽스처에서 사전 검사(pre)와 실제 장면 노드 수(scene)를 비교한다. 장면은 힙 1GB·120초 상한.
# 사용법: sh tests/skp/budget_run.sh <파일 목록 txt>   (결과: .build/budget-lines.jsonl)
ROOT=$(cd "$(dirname "$0")" && pwd)
: > "$ROOT/.build/budget-lines.jsonl"
while IFS= read -r f; do
  [ -n "$f" ] || continue
  pre=$(timeout 60 node --max-old-space-size=1024 "$ROOT/.build/budget_check.mjs" "$f" pre 2>/dev/null) || pre='{"error":"pre crashed"}'
  scene=$(timeout 120 node --max-old-space-size=1024 "$ROOT/.build/budget_check.mjs" "$f" scene 2>/dev/null); code=$?
  [ $code -eq 0 ] && [ -n "$scene" ] || scene="{\"status\":\"budget_exceeded\",\"exit\":$code}"
  printf '%s\t%s\t%s\n' "$f" "$pre" "$scene" >> "$ROOT/.build/budget-lines.jsonl"
done < "$1"
