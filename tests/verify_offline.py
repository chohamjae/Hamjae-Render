import json
import sys
from playwright.sync_api import sync_playwright

HTML = sys.argv[1]
SHOT = sys.argv[2]

result = {"webgl2": None, "console_errors": [], "external_requests": [], "file_loaded": None, "renderer": None, "fps_text": None}

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path="/usr/bin/google-chrome",
        headless=True,
        args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
    )
    ctx = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
    page = ctx.new_page()

    # Offline check: abort every request that is not the local file itself.
    def handle_route(route):
        url = route.request.url
        if url.startswith("file://"):
            route.continue_()
        else:
            result["external_requests"].append(url)
            route.abort()
    ctx.route("**/*", handle_route)

    page.on("console", lambda m: result["console_errors"].append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: result["console_errors"].append(str(e)))

    page.goto("file://" + HTML)
    page.wait_for_timeout(2500)

    result["webgl2"] = page.evaluate("() => { const c=document.createElement('canvas'); return !!c.getContext('webgl2'); }")
    result["renderer"] = page.inner_text("#status")
    result["stats"] = page.inner_text("#stat")
    result["fps_text"] = page.inner_text("#fps")
    msg_visible = page.is_visible("#msg")
    result["error_message_visible"] = msg_visible

    # Interaction: drag to orbit, then confirm the image changed
    before = page.screenshot()
    page.mouse.move(640, 400)
    page.mouse.down()
    page.mouse.move(760, 430, steps=12)
    page.mouse.up()
    page.wait_for_timeout(600)
    after = page.screenshot()
    result["drag_changed_view"] = before != after

    page.wait_for_timeout(200)
    page.screenshot(path=SHOT)
    # Unsupported file type message path
    page.set_input_files("#file", files=[{"name": "test.skp", "mimeType": "application/octet-stream", "buffer": b"\x00\x01"}])
    page.wait_for_timeout(300)
    result["skp_message"] = page.inner_text("#msg") if page.is_visible("#msg") else None

    browser.close()

print(json.dumps(result, ensure_ascii=False, indent=2))
