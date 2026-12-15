#!/usr/bin/env python3
"""Node 기준 결과와 Chrome(오프라인 HTML)의 결과를 픽스처 전체에서 비교한다.

사용법: python3 tests/skp/run_check.py <픽스처 디렉터리> <Node 기준 JSON> [--chrome 경로]
종료 코드: 모든 파일이 일치하고 외부 요청과 페이지 오류가 0건이면 0, 아니면 1.
"""
import base64
import json
import os
import pathlib
import sys
from playwright.sync_api import sync_playwright

KEYS = ["version", "defs", "materials", "faces", "edges", "meshes", "triangles"]


def main():
    fix = pathlib.Path(sys.argv[1])
    ref = json.loads(pathlib.Path(sys.argv[2]).read_text(encoding="utf-8"))
    html = (pathlib.Path(__file__).parent / ".build" / "skp-offline.html").resolve()
    chrome = os.environ.get("CHROME_PATH", "/usr/bin/google-chrome")

    external, errors, got = [], [], {}
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=chrome, headless=True)
        ctx = browser.new_context()

        def route(r):
            if r.request.url.startswith("file://"):
                r.continue_()
            else:
                external.append(r.request.url)
                r.abort()

        ctx.route("**/*", route)
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
        page.goto(html.as_uri())
        for name in sorted(ref):
            if ref[name].get("status") == "budget_exceeded":
                continue
            b64 = base64.b64encode((fix / name).read_bytes()).decode()
            try:
                got[name] = page.evaluate("b => skpSummary(b)", b64)
            except Exception as e:  # 페이지 측 예외는 실패로 기록
                got[name] = {"error": str(e).split("\n")[0][:160]}
        browser.close()

    same, diff = 0, []
    for name in sorted(ref):
        if ref[name].get("status") == "budget_exceeded":
            continue  # 상한 초과 파일은 Chrome 비교 대상이 아니다 (run.sh에서 기록)
        r, g = ref[name], got.get(name, {})
        if "error" in r or "error" in g:
            ok = ("error" in r) and ("error" in g)
        else:
            ok = all(r.get(k) == g.get(k) for k in KEYS)
        if ok:
            same += 1
        else:
            diff.append({"file": name, "node": r, "chrome": g})

    skipped = sorted(n for n in ref if ref[n].get("status") == "budget_exceeded")
    result = {
        "fixtures": len(ref),
        "budget_exceeded_skipped": skipped,
        "identical": same,
        "different": len(diff),
        "external_requests": len(external),
        "page_errors": errors[:5],
        "differences": diff[:5],
    }
    print(json.dumps(result, ensure_ascii=False, indent=1))
    ok_all = same == len(ref) - len(skipped) and not external and not errors and not diff
    return 0 if ok_all else 1


if __name__ == "__main__":
    sys.exit(main())
