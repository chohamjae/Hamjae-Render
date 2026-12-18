"""composite.glsl swatch(id)의 단정밀도 재현 (Object ID / Material ID 패스 색)."""
import numpy as np

K = np.array([0.618034, 0.37489, 0.77821], dtype=np.float32)


def colors(n, fma=False):
    """ID 1..n의 8비트 RGB (n×3 int32)."""
    ids = np.arange(1, n + 1, dtype=np.float32)[:, None]
    p = ids * K
    f = p - np.floor(p)
    if fma:
        v = (f.astype(np.float64) * np.float64(np.float32(0.82)) + np.float64(np.float32(0.13))).astype(np.float32)
    else:
        v = (f * np.float32(0.82)).astype(np.float32) + np.float32(0.13)
    return np.clip(np.rint(v.astype(np.float64) * 255), 0, 255).astype(np.int32)
