#!/usr/bin/env python3
"""Object ID / Material ID 패스 색(swatch)의 8비트 충돌 수를 계산한다.

studio/src/shaders/composite.glsl:
  vec3 swatch(float id){ return fract(id*vec3(.618034,.37489,.77821))*.82+.13; }
GLSL highp float(IEEE 단정밀도)를 numpy float32로 재현하고, RGBA8 저장(round(v*255))을 거친 색을 비교한다.
GPU가 곱셈-덧셈을 융합(FMA)하는 경우도 따로 계산한다. 같은 색이면 클립스튜디오 색 선택에서 두 물체가 합쳐진다.
"""
import json
import sys

import numpy as np

from swatch import colors


def stats(c, near=2):
    key = (c[:, 0] << 16) | (c[:, 1] << 8) | c[:, 2]
    uniq, inv, cnt = np.unique(key, return_inverse=True, return_counts=True)
    colliding_ids = int((cnt[inv] > 1).sum())
    # 채널마다 ±near 이내인 쌍 (매직 완드 허용치가 작아도 합쳐질 수 있는 색)
    grid = {}
    for i, (r, g, b) in enumerate(c.tolist()):
        grid.setdefault((r, g, b), []).append(i)
    close = 0
    for (r, g, b), ids in grid.items():
        for dr in range(-near, near + 1):
            for dg in range(-near, near + 1):
                for db in range(-near, near + 1):
                    if (dr, dg, db) == (0, 0, 0):
                        continue
                    other = grid.get((r + dr, g + dg, b + db))
                    if other:
                        close += len(ids) * len(other)
    return {"ids": len(c), "distinct_colors": int(len(uniq)), "ids_sharing_a_color": colliding_ids,
            "pairs_within_2_levels": close // 2}


def first_collision(c):
    seen = {}
    for i, rgb in enumerate(map(tuple, c.tolist()), start=1):
        if rgb in seen:
            return {"id": i, "same_as": seen[rgb], "rgb": rgb}
        seen[rgb] = i
    return None


out = {}
for fma in (False, True):
    c = colors(65535, fma)
    rows = []
    for n in (255, 1000, 5000, 10000, 23280, 32767, 65535):
        rows.append(stats(c[:n]))
    out["fma" if fma else "separate"] = {"rows": rows, "first_collision": first_collision(c)}
print(json.dumps(out, indent=1))
