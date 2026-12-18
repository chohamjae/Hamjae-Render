// 평가용 소프트웨어 래스터라이저: 깊이 버퍼와 원래 소품 번호 버퍼를 만든다 (근평면 클리핑 포함).
export function perspectiveCamera({ eye, target, fov = 49, aspect = 16 / 9, near = 0.05, far = 3000 }) {
  const top = near * Math.tan((fov * Math.PI) / 360), height = 2 * top, width = aspect * height
  const left = -width / 2, right = left + width, bottom = top - height
  const x = (2 * near) / (right - left), y = (2 * near) / (top - bottom)
  const a = (right + left) / (right - left), b = (top + bottom) / (top - bottom)
  const c = -(far + near) / (far - near), d = (-2 * far * near) / (far - near)
  const projection = [x, 0, 0, 0, 0, y, 0, 0, a, b, c, -1, 0, 0, d, 0]
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]]
  const norm = (v) => { const l = Math.hypot(...v); return v.map((t) => t / l) }
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
  const zA = norm(sub(eye, target)), xA = norm(cross([0, 1, 0], zA)), yA = cross(zA, xA)
  const world = [...xA, 0, ...yA, 0, ...zA, 0, ...eye, 1]
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
  const inverse = [xA[0], yA[0], zA[0], 0, xA[1], yA[1], zA[1], 0, xA[2], yA[2], zA[2], 0, -dot(xA, eye), -dot(yA, eye), -dot(zA, eye), 1]
  return {
    near, far, isOrthographicCamera: false,
    projectionMatrix: { elements: projection }, matrixWorld: { elements: world }, matrixWorldInverse: { elements: inverse },
  }
}

export function viewProjection(cam) {
  const a = cam.projectionMatrix.elements, b = cam.matrixWorldInverse.elements, o = new Float64Array(16)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]
  return o
}

export class Raster {
  constructor(W, H, vp) {
    this.W = W; this.H = H; this.vp = vp
    this.depth = new Float32Array(W * H).fill(Infinity)
    this.id = new Int32Array(W * H)
    this.poly = new Float64Array(5 * 4)
  }
  // 월드 좌표 삼각형 하나 (9개 값)와 번호
  tri(p, id) {
    const m = this.vp, poly = []
    for (let v = 0; v < 3; v++) {
      const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2]
      poly.push([m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14], m[3] * x + m[7] * y + m[11] * z + m[15]])
    }
    // 근평면 z > -w 클리핑 (Sutherland–Hodgman)
    const inside = (q) => q[2] + q[3] >= 0
    let list = poly
    if (!poly.every(inside)) {
      if (!poly.some(inside)) return
      const out = []
      for (let i = 0; i < list.length; i++) {
        const A = list[i], B = list[(i + 1) % list.length]
        const ia = inside(A), ib = inside(B)
        if (ia) out.push(A)
        if (ia !== ib) {
          const da = A[2] + A[3], db = B[2] + B[3], t = da / (da - db)
          out.push(A.map((v, k) => v + (B[k] - v) * t))
        }
      }
      list = out
    }
    const W = this.W, H = this.H
    const s = list.map((q) => [((q[0] / q[3]) * 0.5 + 0.5) * W, (1 - ((q[1] / q[3]) * 0.5 + 0.5)) * H, q[2] / q[3]])
    for (let k = 1; k + 1 < s.length; k++) this.fill(s[0], s[k], s[k + 1], id)
  }
  fill(a, b, c, id) {
    const W = this.W, H = this.H
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (!area) return
    let x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])))
    let y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])))
    if (x0 > x1 || y0 > y1) return
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5
        let w0 = (b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)
        let w1 = (c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)
        let w2 = (a[0] - px) * (b[1] - py) - (a[1] - py) * (b[0] - px)
        if (area < 0) { w0 = -w0; w1 = -w1; w2 = -w2 }
        if (w0 < 0 || w1 < 0 || w2 < 0) continue
        const z = (w0 * a[2] + w1 * b[2] + w2 * c[2]) / Math.abs(area)
        const i = y * W + x
        if (z < this.depth[i]) { this.depth[i] = z; this.id[i] = id }
      }
    }
  }
}
