// studio/src/navigation.js navigationMesh의 동작을 three.js 없이 그대로 옮긴 비교용 사본.
// 면적 계산(Vector3 sub/cross/length), 구간, 배율 보정, 경계 구간 분배 순서를 원본과 같게 유지한다.
// onTri(o, p, tri) 콜백은 평가용이다 (원본에는 없음).
const bins = 256
const bucket = (area) => Math.min(bins - 1, Math.max(0, Math.floor(Math.log2(area) * 4) + 128))
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

function measure(geo, start, count) {
  const attr = geo.attributes.position, index = geo.index
  const levels = new Uint8Array(count / 3)
  const freq = new Map()
  const vid = (i) => (index ? index.getX(i) : i)
  for (let i = 0; i < levels.length; i++) {
    const j = start + i * 3
    const a = vid(j), b = vid(j + 1), c = vid(j + 2)
    const ax = attr.getX(a), ay = attr.getY(a), az = attr.getZ(a)
    const ux = attr.getX(b) - ax, uy = attr.getY(b) - ay, uz = attr.getZ(b) - az
    const vx = attr.getX(c) - ax, vy = attr.getY(c) - ay, vz = attr.getZ(c) - az
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx
    const area = Math.sqrt(cx * cx + cy * cy + cz * cz)
    if (!(area > 0)) continue
    const level = Math.max(1, bucket(area))
    levels[i] = level
    freq.set(level, (freq.get(level) || 0) + 1)
  }
  return { levels, freq, start }
}
function mul(a, b) {
  const o = new Array(16)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]
  return o
}

export function currentNavigationMesh(scene, budget = 110000, onTri) {
  const hist = new Uint32Array(bins)
  const cache = new Map(), parts = []
  for (const o of scene.objects) {
    if (!o.visible) continue
    for (const p of o.parts) {
      const { geo, mat } = p
      if (mat.opacity < 0.2) continue
      const start = p.start || 0, count = p.count ?? geo.index?.count ?? geo.attributes.position.count
      const key = geo.id + '/' + start + '/' + count
      let item = cache.get(key)
      if (!item) { item = measure(geo, start, count); cache.set(key, item) }
      const e = mul(o.matrix.elements, p.local ? p.local.elements : IDENT)
      const x = Math.hypot(e[0], e[1], e[2]), y = Math.hypot(e[4], e[5], e[6]), z = Math.hypot(e[8], e[9], e[10])
      const offset = bucket(Math.max(x * y, y * z, x * z)) - 128
      for (const [k, n] of item.freq) hist[Math.max(0, Math.min(255, k + offset))] += n
      parts.push({ o, p, offset, item, e })
    }
  }
  let total = 0, limit = bins
  while (limit > 0 && total < budget) total += hist[--limit]
  const take = Math.min(budget, total)
  const cut = (take - total + hist[limit]) / (hist[limit] || 1)
  const tris = []
  let remainder = 0.5
  for (const { o, p, offset, item } of parts) {
    const { levels } = item
    for (let i = 0; i < levels.length; i++) {
      if (!levels[i]) continue
      const level = Math.max(0, Math.min(255, levels[i] + offset))
      if (level < limit) continue
      if (level === limit && (remainder += cut) < 1) continue
      if (level === limit) remainder--
      tris.push(i)
      if (onTri) onTri(o, p, i)
    }
  }
  return { count: tris.length, limit, take }
}
