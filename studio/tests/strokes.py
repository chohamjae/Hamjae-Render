"""Measure actual outline exports for three distant, curved cables in the street scene."""

import argparse
import io
import json
import math
import os
from pathlib import Path
import zipfile

from PIL import Image
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument("--html", type=Path, default=root / "dist/index.html")
parser.add_argument("--out", type=Path, default=root / "dist/stroke-checks")
parser.add_argument("--baseline", action="store_true", help="Record missing samples in a pre-fix build")
args = parser.parse_args()
args.out.mkdir(exist_ok=True, parents=True)
W, H, arc = 1373, 745, 187
yaw, pitch = 0.006, -0.307
cy, sy, cp, sp = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch)
eye = (0.229, 0.936, 15.54)


def project(t, cable):
    # Equisolid projection of each world-space cable joint, independent of WebGL.
    x = 3.98 * (2 * t - 1) - eye[0]
    y = 7.6 - 4 * t * (1 - t) * (1.19 + 0.19 * cable) - eye[1]
    z = -16.06 + 3.4 * t - eye[2]
    u, v, w = cy * x - sy * z, -sp * sy * x + cp * y - sp * cy * z, -cp * sy * x - sp * y - cp * cy * z
    n = math.hypot(u, v, w)
    f = 0.5 * math.hypot(W, H) / math.sin(math.radians(arc) / 4) / math.sqrt(2 * n * (n + w))
    return W * 0.5 + u * f, H * 0.5 - v * f


def samples(alpha):
    # Allow the two neighbouring rows for AA. The centre lines are over 3px apart here.
    for cable in range(3):
        points = [project(i / 14, cable) for i in range(15)]
        for x in range(660, 724):
            i = next(i for i, (u, _) in enumerate(points) if u > x + 0.5)
            x0, y0 = points[i - 1]
            x1, y1 = points[i]
            y = math.floor(y0 + (y1 - y0) * (x + 0.5 - x0) / (x1 - x0))
            yield max(alpha.getpixel((x, y + j)) for j in (-1, 0, 1))


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_BIN") or None)
    ctx = browser.new_context(offline=True, viewport={"width": 1920, "height": 885}, accept_downloads=True)
    page = ctx.new_page()
    page.set_default_timeout(90000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    page.goto(args.html.resolve().as_uri())
    page.wait_for_selector("#gl[data-draw]")
    canvas = page.locator("#gl")
    with page.expect_download() as download:
        page.click("#files")
        page.click("#saveProject")
    with zipfile.ZipFile(download.value.path()) as archive:
        data = json.loads(archive.read("project.json"))
    scene = data["data"]
    objects = page.locator("#objects .item > span").all_text_contents()
    assert len(objects) == len(scene["objects"])
    scene["state"]["style"].update(outerWidth=1, innerWidth=0.72, lineStyle=2)

    def change(action):
        last = canvas.get_attribute("data-draw")
        action()
        page.wait_for_function("s => document.getElementById('gl').dataset.draw!==s", arg=last)
        assert page.evaluate("__hamjae.getState().status") == "running"

    def load_pose(rise=0, cables=True):
        target = [eye[0] - 25 * cp * sy, eye[1] + rise - 25 * sp, eye[2] - 25 * cp * cy]
        scene["state"]["cam"].update(yaw=yaw, pitch=pitch, dist=25, target=target, proj="fish", fishAngle=arc)
        for name, obj in zip(objects, scene["objects"]):
            obj["visible"] = not name.startswith("업무동") and (cables or name != "전신주와 가공선")
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as archive:
            archive.writestr("project.json", json.dumps(data))
        file = {"name": "street.hjr", "mimeType": "application/zip", "buffer": buf.getvalue()}
        change(lambda: page.set_input_files("#projectInput", file))

    def outline():
        page.click("#export")
        page.select_option("#format", "png")
        page.fill("#w", str(W))
        page.fill("#h", str(H))
        page.select_option("#exportPass", "2")
        with page.expect_download() as event:
            change(lambda: page.click("#render"))
        img = Image.open(event.value.path()).getchannel("A")
        assert img.size == (W, H)
        return img

    load_pose()
    page.click("#tab1")
    if not args.baseline:
        assert page.input_value("[data-key=innerWidth] input[type=number]") == "1"
    results = {}
    for style in (2, 1):
        if page.input_value("#pen") != str(style):
            change(lambda: page.select_option("#pen", str(style)))
        if style == 2:
            canvas.screenshot(path=args.out / "street.png")
            page.screenshot(path=args.out / "editor.png")
        values = list(samples(outline()))
        assert len(values) == 192
        results[str(style)] = {"probes": len(values), "empty": values.count(0), "minimum_peak": min(values)}
        print(style, results[str(style)], flush=True)
        if not args.baseline:
            assert min(values) >= 20
    if not args.baseline:
        # Shift the camera up so the back cables pass behind the traffic signal.
        load_pose(rise=1.5)
        shown = outline()
        load_pose(rise=1.5, cables=False)
        hidden = outline()
        region = (626, 452, 646, 465)
        assert shown.crop(region).tobytes() == hidden.crop(region).tobytes()
        assert shown.crop((660, 454, 724, 478)).tobytes() != hidden.crop((660, 454, 724, 478)).tobytes()
        results["occlusion"] = True
    assert not errors, errors
    assert page.evaluate("document.querySelector('#gl').getContext('webgl2').getError()") == 0
    (args.out / "results.json").write_text(json.dumps(results, indent=2) + "\n")
    browser.close()
