// Camera movement only. Retain the largest actual faces within a global budget.
// Build the area table once per shared geometry, not once per SKP occurrence.
import { Matrix3, Matrix4, Vector3 } from 'three'
import { identity, rgb } from './model.js'

const bins = 256
const bucket = (area) => Math.min(bins - 1, Math.max(0, Math.floor(Math.log2(area) * 4) + 128))

function measure(geo, start, count) {
  const attr = geo.attributes.position,
    index = geo.index
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  const levels = new Uint8Array(count / 3)
  const freq = new Map()
  const point = (p, i) => p.fromBufferAttribute(attr, index ? index.getX(i) : i)
  for (let i = 0; i < levels.length; i++) {
    const j = start + i * 3
    point(a, j)
    const area = point(b, j + 1)
      .sub(a)
      .cross(point(c, j + 2).sub(a))
      .length()
    if (!(area > 0)) continue
    const level = Math.max(1, bucket(area))
    levels[i] = level
    freq.set(level, (freq.get(level) || 0) + 1)
  }
  return { levels, freq, start }
}

export function navigationMesh(scene, budget = 110000) {
  const hist = new Uint32Array(bins)
  const cache = new Map(),
    parts = []
  const temp = new Matrix4()
  for (const o of scene.objects) {
    if (!o.visible) continue
    for (const p of o.parts) {
      const { geo, mat } = p
      if (mat.opacity < 0.2) continue
      const start = p.start || 0,
        count = p.count ?? geo.index?.count ?? geo.attributes.position.count
      const key = geo.id + '/' + start + '/' + count
      let item = cache.get(key)
      if (!item) {
        item = measure(geo, start, count)
        cache.set(key, item)
      }
      // Upper bound on transformed face area for non-uniform scales.
      const { elements: e } = temp.multiplyMatrices(o.matrix, p.local || identity)
      const x = Math.hypot(e[0], e[1], e[2]),
        y = Math.hypot(e[4], e[5], e[6]),
        z = Math.hypot(e[8], e[9], e[10])
      const offset = bucket(Math.max(x * y, y * z, x * z)) - 128
      for (const [k, n] of item.freq) hist[Math.max(0, Math.min(255, k + offset))] += n
      parts.push({ o, p, offset, item })
    }
  }
  let total = 0,
    limit = bins
  while (limit > 0 && total < budget) total += hist[--limit]
  const take = Math.min(budget, total),
    out = new Float32Array(take * 3 * 9)
  // Distribute equal-area faces across the whole scene, without random changes.
  const cut = (take - total + hist[limit]) / (hist[limit] || 1)
  const normal = new Matrix3(),
    pos = new Vector3(),
    n = new Vector3()
  let remainder = 0.5,
    k = 0
  for (const { o, p, offset, item } of parts) {
    const { geo, mat } = p,
      { levels, start } = item
    const { position, normal: normals } = geo.attributes
    let color
    for (let i = 0; i < levels.length; i++) {
      if (!levels[i]) continue
      const level = Math.max(0, Math.min(255, levels[i] + offset))
      if (level < limit) continue
      if (level === limit && (remainder += cut) < 1) continue
      if (level === limit) remainder--
      if (!color) {
        temp.multiplyMatrices(o.matrix, p.local || identity)
        normal.getNormalMatrix(temp)
        color = rgb(mat.color)
      }
      for (let v = 0; v < 3; v++) {
        const j = start + i * 3 + v,
          idx = geo.index ? geo.index.getX(j) : j
        pos.fromBufferAttribute(position, idx).applyMatrix4(temp).toArray(out, k)
        if (normals) n.fromBufferAttribute(normals, idx).applyNormalMatrix(normal)
        else n.set(0, 1, 0)
        n.toArray(out, k + 3)
        out.set(color, k + 6)
        k += 9
      }
    }
  }
  return out.subarray(0, k)
}

export const previewVS = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
uniform mat4 vp;
uniform vec3 sunDir, sunColor, ambientColor;
uniform float power,ambient;
out vec3 lit;
void main(){
  gl_Position=vp*vec4(position,1.);
  float L=max(dot(normal,sunDir),0.);
  lit=color*(ambientColor*(ambient*.92+.13)+sunColor*power*(L*.63+.05));
}`
export const previewFS = `#version 300 es
precision highp float;
in vec3 lit;
out vec4 result;
void main(){result=vec4(lit,1.);}`
export const previewBlit = `#version 300 es
precision highp float;
uniform sampler2D photo;
uniform vec3 sky,horizon;
uniform bool transparent;
in vec2 uv;
out vec4 result;
void main(){
  vec4 c=texture(photo,uv);
  vec3 bg=mix(horizon,sky,smoothstep(.3,1.,uv.y));
  result=transparent?vec4(c.rgb/max(c.a,.001),c.a):vec4(c.rgb+bg*(1.-c.a),1.);
}`
