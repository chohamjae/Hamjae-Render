"""Offline regression suite. Run against a built file, without a local server."""

import argparse
import hashlib
import io
import json
import os
from pathlib import Path
from time import monotonic
import zipfile

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--html", type=Path, default=ROOT.parent / "dist/index.html")
parser.add_argument("--out", type=Path, default=ROOT / "dist/checks")
parser.add_argument("--fixtures", type=Path)
parser.add_argument("--models", type=Path)
parser.add_argument("--screens", action="store_true")
parser.add_argument("--only", default="all", choices=("all", "skp", "ui", "outputs", "scenes", "models"))
args = parser.parse_args()
out = args.out
out.mkdir(exist_ok=True, parents=True)
errors, external = [], []
report = {"errors": errors, "requests": external}


def log(*a):
    print(*a, flush=True)


def draw():
    return page.locator("#gl").get_attribute("data-draw")


def changed(fn):
    last = draw()
    fn()
    page.wait_for_function('v => document.querySelector("#gl").dataset.draw !== v', arg=last)


def select(id, value):
    changed(lambda: page.select_option("#" + id, str(value)))


def digest():
    return page.evaluate("""()=>{
        const c=document.querySelector('#gl'), g=c.getContext('webgl2')
        const b=new Uint8Array(c.width*c.height*4)
        g.readPixels(0,0,c.width,c.height,g.RGBA,g.UNSIGNED_BYTE,b)
        if(g.getError())throw Error('WebGL readback error')
        let hash=0;for(const v of b) hash=(Math.imul(hash,31)+v)|0
        return hash
    }""")


def screenshot(name, full=False):
    target = out / (name + ".png")
    if full:
        page.screenshot(path=str(target))
    else:
        page.locator("#gl").screenshot(path=str(target))
    im = Image.open(target)
    assert im.convert("L").getextrema()[1] - im.convert("L").getextrema()[0] > 15, name


def save(fmt, w=360, h=240, p=0, transparent=False):
    page.click("#export")
    page.select_option("#format", fmt)
    page.fill("#w", str(w))
    page.fill("#h", str(h))
    if fmt in ["png", "jpeg"]:
        page.select_option("#exportPass", str(p))
    if fmt != "jpeg":
        page.set_checked("#alphaOutput", transparent)
    last = draw()
    with page.expect_download(timeout=90000) as event:
        page.click("#render")
    path = out / ("test." + fmt)
    event.value.save_as(path)
    page.wait_for_function('v=>document.querySelector("#gl").dataset.draw!==v', arg=last)
    log(fmt, path.stat().st_size)
    return path


def outputs():
    select("scenes", 2)
    file = save("png", 480, 760, transparent=True)
    im = Image.open(file)
    assert im.size == (480, 760) and im.getchannel("A").getextrema() == (0, 255)
    assert Image.open(save("jpeg")).format == "JPEG"
    hashes = set()
    with zipfile.ZipFile(save("zip")) as z:
        assert len(z.namelist()) == 17
        for name in z.namelist():
            im = Image.open(io.BytesIO(z.read(name))).convert("RGBA")
            assert im.size == (360, 240) and im.getbbox(), name
            hashes.add(hashlib.sha256(im.tobytes()).hexdigest())
    log("unique passes", len(hashes))
    assert len(hashes) == 17
    report["passes"] = len(hashes)
    page.fill("#alpha", "63")
    page.select_option("#mode", "1")
    psd = save("psd")
    from psd_tools import PSDImage

    doc = PSDImage.open(psd)
    outline = next(l for l in doc if l.name.startswith("Outline"))
    log("PSD", len(doc), doc.size, outline.opacity, str(outline.blend_mode))
    assert len(doc) == 17 and doc.size == (360, 240) and abs(outline.opacity - 161) <= 1
    assert outline.blend_mode.value == b"mul " and doc[-1].name.startswith("Beauty")
    report["psd_layers"] = len(doc)


def test_ui():
    bounding = page.locator("#gl").bounding_box()
    x, y = bounding["x"] + 180, bounding["y"] + 120
    before = digest()
    page.mouse.move(x, y)
    page.mouse.down()
    changed(lambda: page.mouse.move(x + 40, y + 30, steps=3))
    page.mouse.up()
    assert digest() != before
    changed(lambda: page.click("#home"))
    assert digest() == before
    select("quality", 0.65)
    start = digest()
    changed(lambda: page.fill("[data-key=power] input[type=number]", "0.15"))
    assert digest() != start
    changed(lambda: page.click("#undo"))
    assert digest() == start
    changed(lambda: page.click("#redo"))
    assert digest() != start
    changed(lambda: page.click("#compare"))
    changed(lambda: page.click("#compare"))
    for i in range(6):
        page.click("#tab" + str(i))
    page.fill("#search", "블룸")
    assert page.is_visible("[data-key=bloom]")
    page.fill("#search", "")
    page.click("#tab3")
    report["projection"] = []
    for proj in page.locator("[data-key=proj] option").evaluate_all("(els)=>els.map(e=>e.value)"):
        if page.input_value("[data-key=proj] select") != proj:
            changed(lambda: page.select_option("[data-key=proj] select", proj))
        report["projection"].append(digest())
        if args.screens:
            screenshot("projection-" + proj)
    assert len(set(report["projection"])) == len(report["projection"])
    select("scenes", 2)
    ref = out / "ref.png"
    Image.new("RGBA", (60, 120), (250, 127, 98, 183)).save(ref)
    changed(lambda: page.set_input_files("#imageInput", ref))
    page.get_by_text("원고 비율 맞춤").click()
    page.wait_for_function("()=>Math.abs(gl.width/gl.height-.5)<.01")
    page.check("[data-key=locked] input")
    assert "move" not in page.locator("#overlay").get_attribute("class")
    with page.expect_download() as event:
        page.click("#savePreset")
    preset = out / "look.json"
    event.value.save_as(preset)
    with page.expect_download() as event:
        page.click("#files")
        page.click("#saveProject")
    path = out / "project.hjr"
    event.value.save_as(path)
    select("scenes", 3)
    changed(lambda: page.set_input_files("#lookInput", preset))
    assert page.input_value("#look") == "네온사인 야경"
    changed(lambda: page.set_input_files("#projectInput", path))
    assert page.input_value("#scenes") == "2" and page.is_visible("#overlay")
    log("camera, undo, redo, tabs, overlay and project OK")
    report["editor"] = True


def models():
    if not args.models:
        return
    report["models"] = {}
    for ext, aux in [("obj", "mtl"), ("gltf", "bin"), ("glb", None), ("fbx", None)]:
        f = args.models / ("fixture." + ext)
        files = [f]
        if aux:
            files.append(f.with_suffix("." + aux))
        page.set_input_files("#modelInput", files)
        page.wait_for_function('name=>document.querySelector("#filename").textContent===name', arg=f.name)
        assert int(page.inner_text("#count")) >= 2
        screenshot("fixture-" + ext)
        pic = Image.open(out / ("fixture-" + ext + ".png")).convert("RGB")
        channels = pic.getextrema()
        assert all(high - low > 80 for low, high in channels), (ext, channels)
        report["models"][ext] = page.inner_text("#stat")
        log(ext, report["models"][ext])
    if not args.fixtures:
        return
    directory = args.fixtures.parents[2] / "cpp/tests/fixtures"
    for name in ["garden_studio_su2017", "coedge_orientation_regression"]:
        f = directory / (name + ".skp")
        if not f.exists():
            continue
        start = monotonic()
        page.set_input_files("#modelInput", f)
        page.wait_for_function(
            'name=>document.querySelector("#filename").textContent===name', arg=f.name, timeout=45000
        )
        screenshot(name)
        report["models"][name] = [
            f.stat().st_size,
            page.inner_text("#count"),
            page.inner_text("#stat"),
            page.inner_text("#status"),
            round(monotonic() - start, 2),
        ]
        log(name, report["models"][name])


def test_skp():
    if not args.fixtures:
        log("SKP suite skipped without --fixtures")
        return
    report["skp"] = {}
    for name in [
        "classic_scenes_2018",
        "capilla_quiroz_v17",
        "gondola_v20",
        "openskptestcube_1_2023",
        "sdk_scene_instance_paint_2021",
        "Untitled",
        "instanced_hidden_vff",
        "instance_textured_paint_2021",
    ]:
        f = args.fixtures / (name + ".skp")
        start = monotonic()
        page.set_input_files("#modelInput", f)
        page.wait_for_function('name=>document.querySelector("#filename").textContent===name', arg=f.name)
        page.wait_for_timeout(150)
        obj = int(page.inner_text("#count"))
        assert obj > 0
        screenshot(name)
        result = [obj, page.inner_text("#status"), round(monotonic() - start, 2)]
        log(name, result)
        report["skp"][name] = result
        if name == "classic_scenes_2018":
            page.click("#tab3")
            sel = 'select[aria-label="저장 구도"]'
            assert page.locator(sel + " option").count() >= 4
            before = digest()
            changed(lambda: page.select_option(sel, "1"))
            assert digest() != before
        if name == "gondola_v20":
            page.click("#tab1")
            before = digest()
            changed(lambda: page.uncheck("[data-key=rawEdges] input"))
            assert digest() != before
    # Reopen an imported model after reload, with only the saved project selected.
    last = page.inner_text("#filename")
    select("look", "노을")
    before = Image.open(save("png", 800, 1280, transparent=True)).convert("RGBA")
    assert before.getbbox() and before.getchannel("A").getextrema() == (0, 255)
    with page.expect_download() as event:
        page.click("#files")
        page.click("#saveProject")
    path = out / "imported.hjr"
    event.value.save_as(path)
    with zipfile.ZipFile(path) as z:
        assert z.read("assets/0") == (args.fixtures / last).read_bytes()
    page.reload()
    page.wait_for_selector("#gl[data-draw]")
    page.set_input_files("#projectInput", path)
    page.wait_for_function('name=>document.querySelector("#filename").textContent===name', arg=last)
    assert page.input_value("#look") == "노을"
    after = Image.open(save("png", 800, 1280, transparent=True)).convert("RGBA")
    assert before.tobytes() == after.tobytes()
    report["skp_project_png"] = [last, *after.size, hashlib.sha256(after.tobytes()).hexdigest()]
    log("SKP project restored and pixels identical", report["skp_project_png"])

    page.set_input_files(
        "#modelInput", {"name": "invalid.skp", "mimeType": "application/octet-stream", "buffer": b"wrong"}
    )
    page.wait_for_function('()=>document.querySelector("#notice").textContent.includes("실패")')
    assert page.inner_text("#filename") == last


def scenes():
    times = []
    count = page.locator("#scenes option").count()
    assert count == 9
    for idx in range(count):
        start = monotonic()
        select("scenes", idx)
        times.append(round(monotonic() - start, 3))
        if idx == 8:
            stats = page.evaluate("window.__hamjae.getState()")
            assert stats["scene"] == "도시 블록" and stats["objectCount"] > 150
            assert stats["renderTargets"]["ok"] and stats["drawCalls"] > 0
        screenshot("scene-" + str(idx))
        if args.screens and idx in [0, 2, 3]:
            screenshot("editor-" + str(idx), True)
    report["scene_submit_s"] = times
    log("scenes", times)
    select("scenes", 0)
    select("quality", 0.65)
    hashes = set()
    for name in page.locator("#look option").all_text_contents():
        select("look", name)
        hashes.add(digest())
    log("presets", len(hashes))
    report["presets"] = len(hashes)
    assert len(hashes) == 20
    for mode in range(9):
        select("mode", mode)
        digest()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME_BIN") or None)
    report["chromium"] = browser.version
    ctx = browser.new_context(offline=True, viewport={"width": 1440, "height": 900}, accept_downloads=True)
    page = ctx.new_page()
    page.set_default_timeout(15000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on(
        "request",
        lambda r: external.append(r.url) if r.url.startswith(("http:", "https:", "ws:", "wss:")) else None,
    )
    try:
        page.goto(args.html.resolve().as_uri())
        page.wait_for_selector("#gl[data-draw]")
        log("ready", report["chromium"], page.inner_text("#stat"))
        if args.only in ["models", "all"]:
            models()
        if args.only in ["ui", "all"]:
            select("scenes", 0)
            test_ui()
        if args.only in ["scenes", "all"]:
            scenes()
        if args.only in ["outputs", "all"]:
            outputs()
        if args.only in ["skp", "all"]:
            test_skp()
        assert not errors and not external, report
    except Exception:
        log("failure", page.locator("#notice").text_content(), page.inner_text("#status"))
        page.screenshot(path=out / "failure.png")
        raise
    finally:
        log(report)
        (out / "results.json").write_text(json.dumps(report, indent=2, ensure_ascii=False))
        browser.close()
