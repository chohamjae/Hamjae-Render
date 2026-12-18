#!/usr/bin/env python3
"""배포 HTML에서 이동 미리보기의 소품 누락을 재현하고 제안 방식과 비교한다.

dist/index.html 원본은 수정하지 않는다. .build/에 세 가지 사본을 만든다.
- current.html: 원본 + 선택 시간 기록만 추가
- reference.html: 예산을 10억으로 올려 모든 삼각형을 같은 미리보기 셰이더로 그림 (비교 기준)
- proposed.html: view_budget.js를 주입하고, 전체 렌더 뒤 첫 이동 프레임에서 카메라 기준으로 다시 선택

사용법: python3 tests/navigation/run_app.py   (먼저 node tests/navigation/make_glb.mjs)
환경 변수 CHROME_PATH (기본 /usr/bin/google-chrome)
"""
import io
import json
import math
import os
import pathlib
import sys
import zipfile

import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent
DIST = ROOT.parents[1] / "dist" / "index.html"
BUILD = ROOT / ".build"
CHROME = os.environ.get("CHROME_PATH", "/usr/bin/google-chrome")

CAMERAS = {
    "C1_room_table": {"eye": [2.6, 1.55, 2.0], "target": [-0.6, 0.6, -1.2], "near": 0.05},
    "C2_room_corner": {"eye": [-2.8, 1.6, 1.8], "target": [2.4, 0.9, -1.6], "near": 0.05},
    "C3_street": {"eye": [16, 1.7, 70], "target": [16, 6, -40], "near": 0.05},
}


def once(text, old, new):
    n = text.count(old)
    if n != 1:
        raise SystemExit(f"패치 위치를 찾지 못함 ({n}회): {old[:70]}")
    return text.replace(old, new)


def make_copies():
    s = DIST.read_text(encoding="utf-8")
    log = "(window.__hjNavLog||(window.__hjNavLog=[])).push"
    cur = once(
        s,
        "warmPreview(){if(!this.previewDirty||!this.scene)return;let e=Cg(this.scene),n=this.gl;",
        "warmPreview(){if(!this.previewDirty||!this.scene)return;let __t=performance.now(),e=Cg(this.scene),n=this.gl;"
        + log + "({kind:'current',ms:performance.now()-__t,tris:e.length/27});",
    )
    ref = once(cur, "function Cg(t,e=11e4)", "function Cg(t,e=1e9)")
    view = (ROOT / "view_budget.js").read_text(encoding="utf-8").replace("export function", "function")
    view += "\nwindow.__hjViewNav=viewNavigationMesh;\n"
    prop = once(
        s,
        "invalidate(){this.previewDirty=!0,",
        "__warmView(c){if(!(this.previewDirty||this.__stale)||!this.scene)return;this.__stale=!1;"
        "let __t=performance.now(),e=window.__hjViewNav(this.scene,c),n=this.gl;"
        "n.bindBuffer(n.ARRAY_BUFFER,this.previewBuffer),n.bufferData(n.ARRAY_BUFFER,e,n.STATIC_DRAW),"
        "this.previewCount=e.length/9,this.previewDirty=!1;"
        + log + "({kind:'proposed',ms:performance.now()-__t,tris:e.length/27})}"
        "invalidate(){this.previewDirty=!0,",
    )
    prop = once(
        prop,
        "navigate({cam:e,style:n},i,r){let s=this.gl;if(this.warmPreview(),!this.previewCount)return!1;",
        "navigate({cam:e,style:n},i,r){let s=this.gl;if(this.__warmView(Vg(e,i/r)),!this.previewCount)return!1;",
    )
    prop = once(
        prop,
        "prepare({cam:e,style:n,layers:i,lights:r},s,o){this.calls=0;",
        "prepare({cam:e,style:n,layers:i,lights:r},s,o){this.__stale=!0;this.calls=0;",
    )
    i = prop.find("<script")
    prop = prop[:i] + "<script>" + view + "</script>" + prop[i:]
    out = {}
    for name, text in (("current", cur), ("reference", ref), ("proposed", prop)):
        path = BUILD / f"{name}.html"
        path.write_text(text, encoding="utf-8")
        out[name] = path
    return out


def cam_state(c):
    off = [e - t for e, t in zip(c["eye"], c["target"])]
    dist = math.sqrt(sum(v * v for v in off))
    return {
        "target": c["target"], "dist": dist, "pitch": math.asin(off[1] / dist), "yaw": math.atan2(off[0], off[2]),
        "near": c["near"], "far": 3000, "fov": 49, "proj": "persp", "roll": 0, "focus": dist,
    }


def run_copy(pw, html, glb, cams):
    browser = pw.chromium.launch(executable_path=CHROME, headless=True)
    ctx = browser.new_context(offline=True, viewport={"width": 1440, "height": 900}, accept_downloads=True)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("request", lambda r: errors.append("external " + r.url) if r.url.startswith(("http:", "https:")) else None)
    page.goto(html.as_uri())
    page.wait_for_selector("#gl[data-draw]")
    canvas = page.locator("#gl")
    state = lambda: page.evaluate("window.__hamjae.getState()")

    def frame_after(action, timeout=180000):
        last = canvas.get_attribute("data-draw")
        action()
        page.wait_for_function("s=>document.getElementById('gl').dataset.draw!==s", arg=last, timeout=timeout)

    frame_after(lambda: page.set_input_files("#modelInput", str(glb)))
    page.wait_for_function(f"()=>__hamjae.getState().scene==={json.dumps(glb.name)}", timeout=180000)
    with page.expect_download(timeout=180000) as ev:
        page.evaluate("document.getElementById('saveProject').click()")
    base = zipfile.ZipFile(io.BytesIO(pathlib.Path(ev.value.path()).read_bytes()))
    manifest = json.loads(base.read("project.json"))
    results = {}
    for name, c in cams.items():
        manifest["data"]["state"]["cam"].update(cam_state(c))
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("project.json", json.dumps(manifest))
            for item in base.namelist():
                if item != "project.json":
                    z.writestr(item, base.read(item))
        proj = BUILD / f"{glb.stem}_{name}.hjr"
        proj.write_bytes(buf.getvalue())
        frame_after(lambda: page.set_input_files("#projectInput", str(proj)))
        page.wait_for_function("()=>__hamjae.getState().status==='running' && !__hamjae.getState().preview", timeout=180000)
        page.select_option("#motion", "fast")
        page.evaluate("window.__hjNavLog=[]")
        box = canvas.bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        page.mouse.move(x, y)
        page.mouse.down()
        frame_after(lambda: page.mouse.move(x + 3, y))
        page.wait_for_function("()=>__hamjae.getState().preview", timeout=180000)
        preview = Image.open(io.BytesIO(canvas.screenshot())).convert("RGB")
        st = state()
        log = page.evaluate("window.__hjNavLog||[]")
        page.mouse.up()
        page.wait_for_function("()=>!__hamjae.getState().preview", timeout=180000)
        page.wait_for_timeout(300)
        full = Image.open(io.BytesIO(canvas.screenshot())).convert("RGB")
        results[name] = {"preview": preview, "full": full, "triangles": st["triangles"], "drawCalls": st["drawCalls"], "log": log}
        page.select_option("#motion", "full")
    browser.close()
    return results, errors


def timing(pw, html, glb, cam, gestures=6):
    """같은 장면에서 이동을 여러 번 반복해 선택 시간(첫 회는 준비 포함)을 잰다."""
    browser = pw.chromium.launch(executable_path=CHROME, headless=True)
    ctx = browser.new_context(offline=True, viewport={"width": 1440, "height": 900}, accept_downloads=True)
    page = ctx.new_page()
    page.goto(html.as_uri())
    page.wait_for_selector("#gl[data-draw]")
    canvas = page.locator("#gl")

    def frame_after(action, timeout=180000):
        last = canvas.get_attribute("data-draw")
        action()
        page.wait_for_function("s=>document.getElementById('gl').dataset.draw!==s", arg=last, timeout=timeout)

    frame_after(lambda: page.set_input_files("#modelInput", str(glb)))
    page.wait_for_function(f"()=>__hamjae.getState().scene==={json.dumps(glb.name)}", timeout=180000)
    with page.expect_download(timeout=180000) as ev:
        page.evaluate("document.getElementById('saveProject').click()")
    base = zipfile.ZipFile(io.BytesIO(pathlib.Path(ev.value.path()).read_bytes()))
    manifest = json.loads(base.read("project.json"))
    manifest["data"]["state"]["cam"].update(cam_state(cam))
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("project.json", json.dumps(manifest))
        for item in base.namelist():
            if item != "project.json":
                z.writestr(item, base.read(item))
    proj = BUILD / f"{glb.stem}_timing.hjr"
    proj.write_bytes(buf.getvalue())
    frame_after(lambda: page.set_input_files("#projectInput", str(proj)))
    page.wait_for_function("()=>__hamjae.getState().status==='running' && !__hamjae.getState().preview", timeout=180000)
    page.select_option("#motion", "fast")
    page.evaluate("window.__hjNavLog=[]")
    box = canvas.bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    frames = []
    for g in range(gestures):
        page.mouse.move(x, y)
        page.mouse.down()
        frame_after(lambda: page.mouse.move(x + 3 + g, y))
        page.wait_for_function("()=>__hamjae.getState().preview", timeout=180000)
        frames.append(Image.open(io.BytesIO(canvas.screenshot())).convert("RGB"))
        page.mouse.up()
        page.wait_for_function("()=>!__hamjae.getState().preview", timeout=180000)
        page.wait_for_timeout(200)
    log = page.evaluate("window.__hjNavLog||[]")
    browser.close()
    return log, frames


def differ(a, b, tol=24):
    x = np.asarray(a, dtype=np.int16)
    y = np.asarray(b, dtype=np.int16)
    return float((np.abs(x - y).max(axis=2) > tol).mean())


def panel(images, labels, width=480):
    tiles = []
    for im, label in zip(images, labels):
        t = im.resize((width, round(im.height * width / im.width)))
        d = ImageDraw.Draw(t)
        d.rectangle([0, 0, width, 22], fill=(0, 0, 0))
        d.text((6, 5), label, fill=(255, 255, 255))
        tiles.append(t)
    out = Image.new("RGB", (width * len(tiles), tiles[0].height), "white")
    for i, t in enumerate(tiles):
        out.paste(t, (i * width, 0))
    return out


def main():
    BUILD.mkdir(exist_ok=True)
    copies = make_copies()
    report = {"html_sha256_source": None, "runs": []}
    import hashlib
    report["html_sha256_source"] = hashlib.sha256(DIST.read_bytes()).hexdigest()
    failed = False
    with sync_playwright() as pw:
        for tag in ("V1", "V2"):
            glb = BUILD / f"room_{tag}.glb"
            runs = {}
            for kind, html in copies.items():
                runs[kind], errs = run_copy(pw, html, glb, CAMERAS)
                if errs:
                    failed = True
                    print(kind, tag, "errors:", errs[:3], flush=True)
            for name in CAMERAS:
                ref = runs["reference"][name]["preview"]
                row = {"scene": tag, "camera": name}
                for kind in ("current", "proposed"):
                    r = runs[kind][name]
                    row[kind] = {
                        "previewTriangles": r["triangles"],
                        "drawCalls": r["drawCalls"],
                        "pixelsDifferentFromAllTriangles": round(differ(r["preview"], ref), 4),
                        "selectionMs": [round(e["ms"], 1) for e in r["log"]],
                    }
                row["referenceTriangles"] = runs["reference"][name]["triangles"]
                report["runs"].append(row)
                print(json.dumps(row, ensure_ascii=False), flush=True)
                panel(
                    [runs["current"][name]["full"], runs["current"][name]["preview"], runs["proposed"][name]["preview"], ref],
                    ["full render (shipped)", "moving preview (shipped)", "moving preview (proposed)", "preview with all triangles"],
                ).save(BUILD / f"panel_{tag}_{name}.png")
    (BUILD / "app-results.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    return 1 if failed else 0


def main_timing():
    BUILD.mkdir(exist_ok=True)
    copies = make_copies()
    out = {}
    with sync_playwright() as pw:
        for tag in ("V1", "V2"):
            glb = BUILD / f"room_{tag}.glb"
            for kind in ("current", "proposed", "reference"):
                if tag == "V1" and kind == "reference":
                    continue
                log, frames = timing(pw, copies[kind], glb, CAMERAS["C1_room_table"], gestures=6 if kind != "reference" else 1)
                out[f"{tag}_{kind}"] = {"selectionMs": [round(e["ms"], 1) for e in log], "first_frame": frames[0]}
                print(tag, kind, [round(e["ms"], 1) for e in log], flush=True)
            # 단색(V2) 장면은 색 차이가 작으므로 낮은 허용치로도 비교한다
            if tag == "V2":
                ref = out["V2_reference"]["first_frame"]
                for kind in ("current", "proposed"):
                    fr = out[f"V2_{kind}"]["first_frame"]
                    print("V2 C1(+3px)", kind, "diff tol24", round(differ(fr, ref, 24), 4), "tol8", round(differ(fr, ref, 8), 4), flush=True)
    (BUILD / "app-timing.json").write_text(json.dumps({k: v["selectionMs"] for k, v in out.items()}, indent=1), encoding="utf-8")


if __name__ == "__main__":
    sys.exit(main_timing() if "--timing" in sys.argv else main())
