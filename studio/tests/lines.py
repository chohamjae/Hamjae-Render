"""Offline line styles, export and navigation regression. Uses only the built-in scene."""
from pathlib import Path
import io
import json
import hashlib
import os
import sys
from PIL import Image
from playwright.sync_api import sync_playwright

html = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / "dist/index.html"
out = html.parent / "line-checks"
out.mkdir(exist_ok=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_BIN") or None)
    ctx = browser.new_context(offline=True, viewport={"width": 1440, "height": 900}, accept_downloads=True)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:", "ws:", "wss:")) else None)
    page.goto(html.as_uri())
    page.wait_for_selector("#gl[data-draw]")
    panel = "[data-key=lineStyle] select"
    canvas = page.locator("#gl")

    def state():
        return page.evaluate("window.__hamjae.getState()")

    def change(action):
        last = canvas.get_attribute("data-draw")
        action()
        page.wait_for_function("s=>document.getElementById('gl').dataset.draw!==s", arg=last)
        assert state()["status"] == "running"

    def select(selector, value):
        if page.input_value(selector) != str(value):
            change(lambda: page.select_option(selector, str(value)))

    def get_export(which, w=354, h=252):
        page.click("#export")
        page.select_option("#format", "png")
        page.fill("#w", str(w))
        page.fill("#h", str(h))
        page.select_option("#exportPass", str(which))
        page.check("#alphaOutput")
        with page.expect_download(timeout=60000) as event:
            change(lambda: page.click("#render"))
        img = Image.open(io.BytesIO(event.value.path().read_bytes())).convert("RGBA")
        assert img.size == (w, h)
        return img

    page.click("#tab1")
    assert state()["lineStyle"] == 1
    for key in ("outerWidth", "innerWidth"):
        row = page.locator(f"[data-key={key}]")
        number = row.locator("input[type=number]")
        slider = row.locator("input[type=range]")
        assert number.get_attribute("min") == slider.get_attribute("min") == "1"
        assert number.input_value() == slider.input_value() == "1"
        number.fill("0.25")
        number.press("Enter")
        assert number.input_value() == slider.input_value() == "1"
        change(lambda: number.fill("2.25"))
        assert slider.input_value() == "2.25"
        change(lambda: page.click("#undo"))
        assert number.input_value() == slider.input_value() == "1"
    print("1px floor, numeric entry, sliders and width undo OK", flush=True)
    observed = set()
    for mode in (0, 1, 2, 3, 4):
        select(panel if mode % 2 else "#pen", mode)
        assert state()["lineStyle"] == mode
        assert state()["samples"] == (4 if mode == 2 else 1)
        assert page.input_value("#pen") == page.input_value(panel)
        shot = canvas.screenshot(path=out / f"style-{mode}.png")
        observed.add(hashlib.sha256(shot).hexdigest())
        if mode == 2:
            page.screenshot(path=out / "precision-editor.png")
            assert get_export(2).getchannel("A").getextrema()[1] > 0
            assert get_export(3).getchannel("A").getextrema()[1] > 0
        elif mode == 3:
            assert get_export(3).getchannel("A").getextrema()[1] == 0
        elif mode == 4:
            assert get_export(2).getchannel("A").getextrema()[1] == 0
    assert len(observed) == 5
    print("5 styles, synchronized controls, exact export dimensions and line alpha OK", flush=True)
    select("#pen", 2)
    select("#look", "노을")
    assert state()["lineStyle"] == 2
    with page.expect_download() as event:
        page.click("#savePreset")
    look = json.loads(event.value.path().read_text())
    assert look["style"]["lineStyle"] == 2
    del look["style"]["lineStyle"]
    del look["style"]["cleanStrength"]
    look["style"].update(outerWidth=0, innerWidth=0.72)
    data = {"name": "legacy.json", "mimeType": "application/json", "buffer": json.dumps(look).encode()}
    change(lambda: page.set_input_files("#lookInput", data))
    assert state()["lineStyle"] == 0
    with page.expect_download() as event:
        page.click("#savePreset")
    migrated = json.loads(event.value.path().read_text())["style"]
    assert migrated["outerWidth"] == migrated["innerWidth"] == 1
    assert migrated["outerAlpha"] == 0 and migrated["innerAlpha"] == look["style"]["innerAlpha"]
    assert get_export(2).getchannel("A").getextrema()[1] == 0
    change(lambda: page.click("#undo"))
    assert state()["lineStyle"] == 2
    print("preset migration and undo OK", flush=True)
    select("#pen", 1)
    page.select_option("#motion", "fast")
    box = canvas.bounding_box()
    x, y = box["x"] + 130, box["y"] + 140
    triangles = state()["triangles"]
    page.mouse.move(x, y)
    start = state()["camera"]
    page.mouse.down()
    change(lambda: page.mouse.move(x+45, y+15))
    assert state()["preview"] and state()["triangles"] <= 110000 and state()["drawCalls"] == 2
    assert state()["camera"]["target"] != start["target"] and state()["camera"]["yaw"] == start["yaw"]
    page.mouse.up()
    page.wait_for_function("()=>!__hamjae.getState().preview")
    assert state()["triangles"] == triangles
    panned = state()["camera"]
    page.mouse.down(button="middle")
    change(lambda: page.mouse.move(x + 65, y + 10))
    assert state()["preview"] and state()["camera"]["target"] == panned["target"]
    assert abs(state()["camera"]["yaw"] - panned["yaw"] + .1) < .0001
    page.mouse.up(button="middle")
    page.wait_for_function("()=>!__hamjae.getState().preview")
    assert state()["triangles"] == triangles
    page.mouse.wheel(0, -80)
    page.wait_for_function("()=>__hamjae.getState().preview")
    page.wait_for_function("()=>!__hamjae.getState().preview")
    page.select_option("#motion", "full")
    page.mouse.down()
    change(lambda: page.mouse.move(x+20, y))
    assert not state()["preview"] and state()["triangles"] == triangles
    page.mouse.up()
    assert page.evaluate("document.querySelector('#gl').getContext('webgl2').getError()") == 0
    assert not errors, errors
    print("fast, restored, zoom and full navigation OK, no external requests or console errors", flush=True)
    browser.close()
