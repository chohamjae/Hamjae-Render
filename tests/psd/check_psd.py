#!/usr/bin/env python3
"""배포 HTML이 저장한 레이어 PSD를 Adobe PSD 규격에 따라 독립적으로 읽어 구조를 검사한다.

검사: 헤더, 레이어 수와 순서, 이름(유니코드 luni), 합성 모드 키, 불투명도, 숨김 플래그,
채널 압축과 크기, 병합 이미지와 최상단 Beauty 레이어의 일치, 데이터 패스(ID) 색 보존.
클립스튜디오 자체의 표시 결과는 이 검사로 확인할 수 없다.

사용법: python3 tests/psd/check_psd.py [dist/index.html]
"""
import io
import json
import os
import pathlib
import struct
import sys

import numpy as np
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "ids"))
from swatch import colors as swatch_colors  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
HTML = pathlib.Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "dist" / "index.html"
OUT = pathlib.Path(__file__).resolve().parent / ".build"
CHROME = os.environ.get("CHROME_PATH", "/usr/bin/google-chrome")
KEYS = {"normal": b"norm", "multiply": b"mul ", "screen": b"scrn", "overlay": b"over", "soft light": b"sLit",
        "hard light": b"hLit", "linear dodge": b"lddg", "darken": b"dark", "lighten": b"lite"}


def export_psd(w=320, h=240, pen=None):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = browser.new_context(offline=True, viewport={"width": 1440, "height": 900}, accept_downloads=True)
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(HTML.as_uri())
        page.wait_for_selector("#gl[data-draw]")
        if pen is not None:
            last = page.get_attribute("#gl", "data-draw")
            page.select_option("#pen", str(pen))
            page.wait_for_function("s=>document.getElementById('gl').dataset.draw!==s", arg=last)
        page.click("#export")
        page.select_option("#format", "psd")
        page.fill("#w", str(w))
        page.fill("#h", str(h))
        with page.expect_download(timeout=120000) as ev:
            page.click("#render")
        data = pathlib.Path(ev.value.path()).read_bytes()
        state = page.evaluate("window.__hamjae.getState()")
        browser.close()
    return data, errors, state


class R:
    def __init__(self, b, p=0):
        self.b, self.p = b, p

    def take(self, n):
        v = self.b[self.p:self.p + n]
        if len(v) != n:
            raise ValueError("파일이 짧음")
        self.p += n
        return v

    def u8(self): return self.take(1)[0]
    def u16(self): return struct.unpack(">H", self.take(2))[0]
    def i16(self): return struct.unpack(">h", self.take(2))[0]
    def u32(self): return struct.unpack(">I", self.take(4))[0]
    def i32(self): return struct.unpack(">i", self.take(4))[0]


def packbits(src, size):
    out, i = bytearray(), 0
    while len(out) < size and i < len(src):
        n = src[i] if src[i] < 128 else src[i] - 256
        i += 1
        if n >= 0:
            out += src[i:i + n + 1]
            i += n + 1
        elif n != -128:
            out += bytes([src[i]]) * (1 - n)
            i += 1
    return bytes(out[:size])


def read_channel(r, w, h):
    comp = r.u16()
    if w == 0 or h == 0:
        return comp, None
    if comp == 0:
        return comp, np.frombuffer(r.take(w * h), np.uint8).reshape(h, w)
    if comp == 1:
        counts = [r.u16() for _ in range(h)]
        rows = [packbits(r.take(c), w) for c in counts]
        return comp, np.frombuffer(b"".join(rows), np.uint8).reshape(h, w)
    raise ValueError(f"지원하지 않는 압축 {comp}")


def parse(b):
    r = R(b)
    assert r.take(4) == b"8BPS", "서명"
    head = {"version": r.u16()}
    r.take(6)
    head.update(channels=r.u16(), height=r.u32(), width=r.u32(), depth=r.u16(), mode=r.u16())
    r.take(r.u32())  # color mode data
    r.take(r.u32())  # image resources
    lm_len = r.u32()
    lm_end = r.p + lm_len
    li_len = r.u32()
    li_end = r.p + li_len
    count = r.i16()
    layers = []
    for _ in range(abs(count)):
        top, left, bottom, right = r.i32(), r.i32(), r.i32(), r.i32()
        nch = r.u16()
        chans = [(r.i16(), r.u32()) for _ in range(nch)]
        assert r.take(4) == b"8BIM", "레이어 서명"
        key = r.take(4)
        opacity, clipping, flags = r.u8(), r.u8(), r.u8()
        r.u8()
        extra_end = r.u32() + r.p
        r.take(r.u32())  # mask
        r.take(r.u32())  # blending ranges
        n = r.u8()
        pname = r.take(n).decode("latin1")
        r.take((4 - (n + 1) % 4) % 4)
        uname = None
        while r.p < extra_end:
            sig, k = r.take(4), r.take(4)
            ln = r.u32()
            data = r.take(ln)
            if k == b"luni":
                cnt = struct.unpack(">I", data[:4])[0]
                uname = data[4:4 + cnt * 2].decode("utf-16-be")
            if ln % 2 and r.p < extra_end:
                pass
        r.p = extra_end
        layers.append({"rect": (top, left, bottom, right), "channels": chans, "key": key.decode("latin1"),
                       "opacity": opacity, "clipping": clipping, "hidden": bool(flags & 2), "flags": flags,
                       "name": uname or pname})
    for L in layers:
        top, left, bottom, right = L["rect"]
        w, h = right - left, bottom - top
        L["data"] = {}
        for cid, ln in L["channels"]:
            start = r.p
            comp, arr = read_channel(r, w, h)
            r.p = start + ln
            L["data"][cid] = arr
            L.setdefault("compression", set()).add(comp)
    r.p = lm_end
    comp = r.u16()
    W, H, C = head["width"], head["height"], head["channels"]
    if comp == 1:
        counts = [r.u16() for _ in range(H * C)]
        planes = [packbits(r.take(c), W) for c in counts]
        merged = np.frombuffer(b"".join(planes), np.uint8).reshape(C, H, W)
    else:
        merged = np.frombuffer(r.take(W * H * C), np.uint8).reshape(C, H, W)
    return head, count, layers, merged


def rgba(L, W, H):
    top, left, bottom, right = L["rect"]
    out = np.zeros((H, W, 4), np.uint8)
    for cid, k in ((0, 0), (1, 1), (2, 2), (-1, 3)):
        a = L["data"].get(cid)
        if a is not None:
            out[top:bottom, left:right, k] = a
    return out


def id_layers_exact(layers, order, W, H):
    """ID 패스 픽셀이 모두 swatch(id) 색 중 하나이고 알파가 0 또는 255인지."""
    out = {}
    for pid, n in ((14, 65535), (15, 32767)):
        L = rgba(layers[order.index(pid)], W, H)
        hit = L[..., 3] > 0
        table = {tuple(c): i + 1 for i, c in enumerate(swatch_colors(n).tolist())}
        found = [table.get(tuple(c)) for c in L[hit][:, :3].tolist()]
        out[pid] = {"opaque": int(hit.sum()), "nonSwatch": sum(1 for f in found if f is None),
                    "ids": len({f for f in found if f}), "partialAlpha": int(((L[..., 3] > 0) & (L[..., 3] < 255)).sum())}
    return out


def main():
    OUT.mkdir(exist_ok=True)
    data, errors, state = export_psd()
    (OUT / "export.psd").write_bytes(data)
    head, count, layers, merged = parse(data)
    sys.path.insert(0, str(ROOT))
    expect_order = [16, 1, 6, 5, 4, 7, 8, 9, 11, 10, 3, 2, 12, 13, 14, 15]
    modes = {4: "multiply", 5: "linear dodge", 6: "multiply", 7: "multiply", 8: "screen", 9: "linear dodge", 10: "screen"}
    names = ["Beauty", "Albedo", "Outline", "Internal Line", "Shadow", "Direct Lighting", "Indirect Lighting",
             "Ambient Occlusion", "Specular", "Emission", "Bloom", "Fog", "Z-Depth", "Normal", "Object ID", "Material ID", "Background"]
    checks = []
    def check(name, ok, detail=""):
        checks.append({"check": name, "ok": bool(ok), "detail": detail})
    check("header 8BPS v1 RGB 8bit", head["version"] == 1 and head["depth"] == 8 and head["mode"] == 3, head)
    check("17 layers (16 passes + Beauty on top)", len(layers) == 17, f"count field {count}")
    for i, pid in enumerate(expect_order):
        L = layers[i]
        check(f"layer {i} name", L["name"].startswith(names[pid] + " · "), L["name"])
        check(f"layer {i} blend", L["key"] == KEYS[modes.get(pid, "normal")].decode(), L["key"])
        check(f"layer {i} opacity 255", L["opacity"] == 255, L["opacity"])
        check(f"layer {i} hidden flag", L["hidden"] == (not (pid < 12 or pid == 16)), L["flags"])
    top = layers[-1]
    check("top layer is Beauty and visible", top["name"].startswith("Beauty") and not top["hidden"] and top["key"] == "norm", top["name"])
    W, H = head["width"], head["height"]
    beauty = rgba(top, W, H)
    m = np.moveaxis(merged, 0, 2)
    diff = int(np.abs(m[..., :3].astype(int) - beauty[..., :3].astype(int)).max()) if m.shape[2] >= 3 else None
    check("merged image equals Beauty layer RGB", diff == 0, f"max diff {diff}")
    oid = rgba(layers[expect_order.index(14)], W, H)
    hit = oid[..., 3] > 0
    colors = {tuple(c) for c in oid[hit][:, :3].tolist()}
    check("Object ID layer has opaque pixels with flat colors", hit.any() and len(colors) >= 2, f"{len(colors)} colors, objects {state.get('objectCount')}")
    check("compression known (raw/RLE)", all(L["compression"] <= {0, 1} for L in layers))
    exact = {"cleanPen": id_layers_exact(layers, expect_order, W, H)}
    d2, e2, _ = export_psd(pen=2)
    (OUT / "export-precision.psd").write_bytes(d2)
    h2, _, l2, _ = parse(d2)
    exact["precisionPen4xAA"] = id_layers_exact(l2, expect_order, h2["width"], h2["height"])
    errors += e2
    for pen, res in exact.items():
        for pid, v in res.items():
            check(f"{pen} pass {pid} pixels are exact ID colors", v["opaque"] > 0 and v["nonSwatch"] == 0 and v["partialAlpha"] == 0, v)
    check("no page errors", not errors, errors[:2])
    report = {"html": str(HTML.relative_to(ROOT)), "bytes": len(data), "size": [W, H], "layers": [
        {"name": L["name"], "blend": L["key"], "opacity": L["opacity"], "hidden": L["hidden"]} for L in layers],
        "objectIdColors": len(colors), "objectCount": state.get("objectCount"), "idExactness": exact, "checks": checks}
    (OUT / "psd-check.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    bad = [c for c in checks if not c["ok"]]
    print(json.dumps({"passed": len(checks) - len(bad), "failed": bad, "layers": report["layers"]}, ensure_ascii=False, indent=1))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
