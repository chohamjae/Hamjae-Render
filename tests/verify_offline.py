#!/usr/bin/env python3
"""단일 HTML 오프라인 실행 및 렌더링 검증 (Playwright + Google Chrome).

사용법:
  python3 tests/verify_offline.py dist/index.html [스크린샷 경로]

검증 항목 (실패 시 종료 코드 1):
  - 정적: 빌드 결과에 외부 스크립트/링크/import 없음, CSP 확인
  - WebGL2 컨텍스트 생성, 셰이더 컴파일/링크 오류 없음, 렌더 상태 running
  - 캔버스 영역 실제 픽셀: 색 다양성 및 한 장면이 그려졌는지
  - 카메라 상태 직접 검증: 드래그 후 yaw 변화량, 휠 후 거리 변화
  - 드래그 전후 캔버스 픽셀 차이 (페이지 전체가 아닌 3D 캔버스 영역만 비교)
  - 렌더 타깃 FBO 완성 여부
  - 콘솔 오류 및 페이지 예외 0건
  - 외부 네트워크 요청 0건 (페이지가 보낸 요청 기준)
  - 잘못된 SKP 오류 및 기존 장면 유지

브라우저 실행 프로필:
  default    : 기본 옵션 (GPU 제한을 무시하지 않음)
결과는 소프트웨어 렌더링 검증으로만 기록한다. 실제 사지방 PC에서의 동작을 보장하지 않는다.
"""
import base64
import json
import os
import pathlib
import re
import sys

from playwright.sync_api import sync_playwright

CHROME = os.environ.get("CHROME_PATH") or os.environ.get("CHROME_BIN") or None
PROFILES = {"default": []}

# 드래그 및 휠 입력 값. 카메라 회전량은 이 값으로부터 정확히 계산된다.
DRAG_DX = 120
DRAG_DY = 40
WHEEL_DY = 300
EXPECTED_YAW_DELTA = -DRAG_DX * 0.005  # orbitCamera.rotate 정의와 일치
YAW_TOL = 0.01
MIN_DISTINCT_COLORS = 100
MIN_DIFF_FRACTION = 0.02


def static_checks(html_path):
    html = pathlib.Path(html_path).read_text(encoding="utf-8")
    checks = []

    def add(name, ok, detail=""):
        checks.append({"name": name, "ok": bool(ok), "detail": detail})

    add("정적: 외부 스크립트 태그 없음", not re.search(r"<script[^>]*\ssrc\s*=", html, re.I))
    add("정적: 외부 link 태그 없음", not re.search(r"<link\b", html, re.I))
    # 라이선스와 SVG 네임스페이스에는 URL 문자열이 있다. 실제 리소스 참조와 요청을 검사한다.
    add("정적: 오프라인 CSP", "default-src 'none'" in html and "connect-src blob: data:;" in html)
    add("정적: 원격 CSS 참조 없음", not re.search(r"(@import|url\()\s*['\"]?(https?:)?//", html, re.I))
    add("정적: 인라인 import 구문 없음", not re.search(r"^\s*import\s", html, re.M))
    add("정적: 단일 HTML 파일 하나", html.count("<script>") == 1)
    return checks


def decode_and_compare(helper, png_a, png_b):
    """두 PNG를 2D 캔버스에서 디코딩해 색 다양성과 차이 비율을 계산한다. (페이지 밖 의존성 없음)"""
    return helper.evaluate(
        """async ([a, b]) => {
            const load = (src) => new Promise((res, rej) => {
                const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src;
            });
            const pixels = async (img) => {
                const c = document.createElement('canvas');
                c.width = img.width; c.height = img.height;
                const x = c.getContext('2d');
                x.drawImage(img, 0, 0);
                return x.getImageData(0, 0, c.width, c.height).data;
            };
            const A = await pixels(await load(a));
            const B = await pixels(await load(b));
            const colors = new Set();
            let diff = 0;
            for (let i = 0; i < A.length; i += 4) {
                colors.add((A[i] << 16) | (A[i + 1] << 8) | A[i + 2]);
                if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 24) diff++;
            }
            return { distinct: colors.size, diffFraction: diff / (A.length / 4), pixels: A.length / 4 };
        }""",
        [png_a, png_b],
    )


def data_url(png_bytes):
    return "data:image/png;base64," + base64.b64encode(png_bytes).decode("ascii")


def wait_running(page, timeout_ms=10000):
    page.wait_for_function(
        "() => window.__hamjae && window.__hamjae.getState().status !== 'starting'",
        timeout=timeout_ms,
    )
    return page.evaluate("() => window.__hamjae.getState()")


def run_profile(name, args, html_path, shot_path):
    checks = []

    def add(check, ok, detail=""):
        checks.append({"name": check, "ok": bool(ok), "detail": detail})

    external = []
    page_errors = []

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, headless=True, args=args)
        ctx = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1, offline=True)

        def route(r):
            if r.request.url == pathlib.Path(html_path).resolve().as_uri() or r.request.url.startswith(("blob:", "data:")):
                r.continue_()
            else:
                external.append(r.request.url)
                r.abort()

        ctx.route("**/*", route)
        page = ctx.new_page()
        page.on("console", lambda m: page_errors.append("console: " + m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append("pageerror: " + str(e)))

        page.goto(pathlib.Path(html_path).resolve().as_uri())
        state = wait_running(page)
        page.wait_for_timeout(800)  # 몇 프레임 진행 후 측정

        state = page.evaluate("() => window.__hamjae.getState()")
        caps = state.get("capabilities") or {}
        add("WebGL2 컨텍스트 생성", caps.get("webgl2") is True, caps.get("renderer", ""))
        add("렌더 상태 running (셰이더 오류 없음)", state["status"] == "running" and state["error"] is None,
            "status=%s error=%s" % (state["status"], state["error"]))
        add("렌더 타깃 FBO 완성", bool(state.get("renderTargets")) and state["renderTargets"]["ok"],
            "그룹=%s" % (state.get("renderTargets") or {}).get("groups"))
        add("장면 오브젝트 로드", state["objectCount"] > 50, "객체 %d개" % state["objectCount"])
        add("변경 시 렌더링", state["drawCalls"] > 0, "드로우콜 %d" % state["drawCalls"])

        canvas = page.locator("#gl")
        before_png = canvas.screenshot()
        before_state = state["camera"]

        box = canvas.bounding_box()
        cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        # A plain click should still pick a material. Middle-click must not pick.
        picked = page.locator("#objects .selected")
        page.locator("#objects .item > span").nth(2).click()
        original = picked.inner_text()
        page.mouse.click(cx, box["y"] + box["height"] * 0.93, button="middle")
        add("휠 클릭으로 선택 유지", picked.inner_text() == original)
        page.mouse.click(cx, box["y"] + box["height"] * 0.93)
        add("왼쪽 클릭으로 면 선택", picked.inner_text() != original
            and page.evaluate("() => window.__hamjae.getState().camera") == before_state, picked.inner_text())

        # 두 버튼으로 같은 거리만큼 이동해 결과가 같은지 확인한다.
        for button in ("left", "right"):
            page.mouse.move(cx, cy)
            page.mouse.down(button=button)
            page.mouse.move(cx + 40, cy + 20, steps=4)
            page.mouse.up(button=button)
            pan = page.evaluate("() => window.__hamjae.getState().camera")
            add(button + " 드래그로 평행 이동",
                all(pan[k] == before_state[k] for k in ("yaw", "pitch", "distance"))
                and pan["target"] != before_state["target"]
                and (button == "left" or pan == left_pan), str(pan["target"]))
            if button == "left":
                left_pan = pan
            page.click("#undo")
            page.wait_for_function("c => JSON.stringify(__hamjae.getState().camera) === JSON.stringify(c)",
                                   arg=before_state)

        # 휠을 누른 상태로 드래그하면 대상과 거리를 유지한 채 회전한다.
        page.mouse.move(cx, cy)
        page.mouse.down(button="middle")
        page.mouse.move(cx + DRAG_DX, cy + DRAG_DY, steps=12)
        page.mouse.up(button="middle")
        page.wait_for_timeout(400)

        after = page.evaluate("() => window.__hamjae.getState()")
        yaw_delta = after["camera"]["yaw"] - before_state["yaw"]
        add("휠 버튼 드래그로 카메라 회전",
            abs(yaw_delta - EXPECTED_YAW_DELTA) <= YAW_TOL
            and abs(after["camera"]["pitch"] - before_state["pitch"] - DRAG_DY * 0.005) <= YAW_TOL
            and all(after["camera"][k] == before_state[k] for k in ("distance", "target")),
            "변화 %.4f, 기대 %.4f" % (yaw_delta, EXPECTED_YAW_DELTA))

        after_png = canvas.screenshot()
        cmp = decode_and_compare(page, data_url(before_png), data_url(after_png))
        add("캔버스 실제 픽셀: 장면이 그려짐 (색 다양성)",
            cmp["distinct"] >= MIN_DISTINCT_COLORS, "서로 다른 색 %d개" % cmp["distinct"])
        add("캔버스 픽셀: 드래그 후 3D 영역 변화",
            cmp["diffFraction"] >= MIN_DIFF_FRACTION,
            "차이 픽셀 비율 %.3f" % cmp["diffFraction"])

        # 휠 줌
        dist_before = after["camera"]["distance"]
        page.mouse.move(cx, cy)
        page.mouse.wheel(0, WHEEL_DY)
        page.wait_for_timeout(300)
        dist_after = page.evaluate("() => window.__hamjae.getState().camera.distance")
        add("휠 줌으로 거리가 변함", dist_after > dist_before,
            "거리 %.3f → %.3f" % (dist_before, dist_after))

        if shot_path and name == "default":
            page.screenshot(path=shot_path)

        # 잘못된 입력이 현재 편집 중인 장면을 지우지 않아야 한다.
        page.set_input_files("#modelInput", files=[{"name": "test.skp", "mimeType": "application/octet-stream", "buffer": b"wrong"}])
        page.wait_for_function("()=>document.querySelector('#notice').textContent.includes('SKP 읽기 실패')")
        current = page.evaluate("() => window.__hamjae.getState()")
        add("손상된 SKP 거부 후 이전 장면 유지",
            current["objectCount"] == state["objectCount"] and current["scene"] == state["scene"]
            and current["status"] == "running", current["scene"])

        browser.close()

    add("외부 네트워크 요청 0건", not external, ", ".join(external[:3]))
    add("콘솔 오류 및 페이지 예외 0건", not page_errors, " | ".join(page_errors[:3]))

    return {"profile": name, "checks": checks, "ok": all(c["ok"] for c in checks)}


def main():
    if len(sys.argv) < 2:
        print("사용법: verify_offline.py <html 경로> [스크린샷 경로]", file=sys.stderr)
        return 2
    html_path = sys.argv[1]
    shot_path = sys.argv[2] if len(sys.argv) > 2 else None

    results = [static_checks(html_path)]
    static_ok = all(c["ok"] for c in results[0])
    profiles = []
    for name, args in PROFILES.items():
        profiles.append(run_profile(name, args, html_path, shot_path))

    report = {
        "static": results[0],
        "profiles": profiles,
        "note": "소프트웨어 렌더링(SwiftShader/llvmpipe) 검증 결과입니다. 실제 GPU 환경 동작은 보장하지 않습니다.",
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))

    all_ok = static_ok and all(p["ok"] for p in profiles)
    for p in profiles:
        for c in p["checks"]:
            print(("PASS " if c["ok"] else "FAIL ") + "[%s] %s %s" % (p["profile"], c["name"], c["detail"]))
    for c in results[0]:
        print(("PASS " if c["ok"] else "FAIL ") + "[static] " + c["name"])
    print("결과: " + ("모두 통과" if all_ok else "실패 있음"))
    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())
