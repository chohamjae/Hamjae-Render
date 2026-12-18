import {
  Matrix4,
  Quaternion,
  Vector3,
  Euler,
  BoxGeometry,
  PlaneGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  SphereGeometry,
} from 'three'
import { SceneData, hex } from './model.js'
import { buildTestCity } from '../../src/scene/city.js'
import { createOrbitCamera } from '../../src/camera/orbitCamera.js'
export const scenes = [
  '연화동 거리',
  '도심 전망대',
  '심야 상점가',
  '2학년 교실',
  '오후의 서재',
  '역 뒤 골목',
  '물안개 호수',
  '성채와 돌다리',
  '도시 블록',
]
export const looks = [
  '맑은 낮',
  '반실사 웹툰풍',
  '네온사인 야경',
  '일출',
  '따뜻한 실내 조명',
  '노을',
  '새벽',
  '다크 판타지',
  '맑은 낮',
]
const V = (...args) => new Vector3(...args)
const box = new BoxGeometry(),
  pole = new CylinderGeometry(0.5, 0.5, 1, 12),
  rock = new IcosahedronGeometry(0.5, 1)
const globe = new SphereGeometry(0.5, 16, 10),
  cone = new CylinderGeometry(0.01, 0.5, 1, 10)
const PI = Math.PI
function texture(type) {
  const c = document.createElement('canvas'),
    g = c.getContext('2d')
  c.width = c.height = 256
  let seed = 122364
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  if (type === 'leaves') {
    for (let i = 0; i < 320; i++) {
      const a = r() * Math.PI * 2,
        rad = Math.sqrt(r()) * 112
      const shade = Math.floor(147 + r() * 108)
      g.fillStyle = 'rgb(' + shade + ',' + shade + ',' + shade + ')'
      g.beginPath()
      g.ellipse(
        128 + rad * Math.cos(a),
        128 + rad * Math.sin(a),
        3 + r() * 5,
        5 + r() * 12,
        a + r(),
        0,
        Math.PI * 2,
      )
      g.fill()
    }
  } else {
    g.fillStyle = '#fafafa'
    g.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 24000; i++) {
      g.fillStyle = 'rgba(12,10,7,' + r() * (type === 'tar' ? 0.28 : 0.065) + ')'
      g.fillRect(r() * 256, r() * 256, 1 + r() * (type === 'wood' ? 39 : 1.5), 0.4 + r())
    }
    if (type === 'brick') {
      g.strokeStyle = '#c4c4c4'
      g.lineWidth = 1.35
      for (let i = -1; i < 9; i++)
        for (let j = -1; j < 14; j++) g.strokeRect(i * 32 + (j % 2) * 16, j * 20, 32, 20)
    }
  }
  return c
}
function label(text, bg, fg, vertical) {
  const c = document.createElement('canvas')
  c.width = vertical ? 192 : 960
  c.height = vertical ? 768 : 192
  const g = c.getContext('2d')
  g.fillStyle = bg
  g.fillRect(0, 0, c.width, c.height)
  g.strokeStyle = fg
  g.lineWidth = 4
  g.strokeRect(10, 10, c.width - 20, c.height - 20)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = fg
  g.font = 'bold 110px "Malgun Gothic","Noto Sans CJK KR",sans-serif'
  if (vertical)
    Array.from(text).forEach((k, i) => g.fillText(k, 96, 36 + ((i + 0.5) * 696) / text.length, 160))
  else g.fillText(text, c.width / 2, c.height / 2, 875)
  return c
}
export function demo(index = 0) {
  const scene = new SceneData(scenes[index])
  let seed = 392537,
    object
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const mat = (...a) => scene.material(...a),
    group = (name, ink = true) => (object = scene.object(name, new Matrix4(), { ink }))
  function piece(geo, m, x, y, z, w, h, d, rz = 0, rx = 0, ry = 0) {
    const q = new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'YXZ'))
    const part = { geo, mat: m, local: new Matrix4().compose(V(x, y, z), q, V(w, h, d)) }
    // Only solid rods and narrow rails have a known, unobstructed centre axis.
    // Do not infer one from the bounds of an arbitrary imported mesh.
    if (geo === pole && h > 8 * w) part.axis = 1
    if (geo === box) {
      const dims = [w, h, d]
      const [lo, mid, hi] = [...dims].sort((a, b) => a - b)
      if (hi > 8 * mid && lo > 0.5 * mid) part.axis = dims.indexOf(hi)
    }
    object.parts.push(part)
  }
  const b = (...p) => piece(box, ...p),
    tube = (...p) => piece(pole, ...p)
  function rod(m, a, c, r) {
    const delta = c.clone().sub(a)
    object.parts.push({
      geo: pole,
      axis: 1,
      mat: m,
      local: new Matrix4().compose(
        a.clone().lerp(c, 0.5),
        new Quaternion().setFromUnitVectors(V(0, 1, 0), delta.clone().normalize()),
        V(r, delta.length(), r),
      ),
    })
  }
  function cable(a, c, drop) {
    let last = a
    for (let i = 1; i <= 14; i++) {
      const t = i / 14,
        p = a.clone().lerp(c, t)
      p.y -= 4 * t * (1 - t) * drop
      rod(wire, last, p, 0.025)
      last = p
    }
  }
  function camera(eye, target, fov) {
    const delta = V(...eye).sub(V(...target)),
      dist = delta.length()
    scene.camera = {
      target,
      dist,
      focus: dist,
      pitch: Math.asin(delta.y / dist),
      yaw: Math.atan2(delta.x, delta.z),
      near: 0.06,
      fov,
    }
  }
  if (index === 8) {
    // Reuse the engine's nested transforms, including the mirrored sign.
    for (const node of buildTestCity()) {
      const item = scene.object(node.name, new Matrix4().fromArray(node.world))
      item.parts.push({ geo: box, mat: mat(node.name, hex(node.color)) })
    }
    const orbit = createOrbitCamera()
    camera(orbit.eye(), orbit.state.target, 45)
    return scene.finish()
  }
  const stone = mat('석재', '#c9bcb2'),
    metal = mat('도장 금속', '#545a67', { reflect: 0.3 }),
    wire = mat('전선', '#2e3444')
  const white = mat('백색 도장', '#f7efdd'),
    dark = mat('흑연', '#363244'),
    wood = mat('참나무', '#ba8052'),
    amber = mat('옐로 오커', '#ecaa39')
  const road = mat('아스팔트', '#737384'),
    leaf = [
      mat('이파리', '#728841'),
      mat('나뭇잎', '#87a450'),
      mat('새잎', '#b7c568'),
      mat('그늘 잎', '#47693c'),
    ]
  const cluster = new PlaneGeometry(),
    leaves = texture('leaves')
  const sprigs = leaf.map((m, i) => mat('잎사귀 ' + (i + 1), m.color, { image: leaves }))
  wood.image = texture('wood')
  const bark = mat('줄기', '#71504a'),
    tiles = mat('바닥 타일', '#b6a89c'),
    red = mat('적벽돌', '#b95d51')
  const glass = mat('청색 유리', '#55738e', { reflect: 0.76, rough: 0.22 })
  const panes = [
    glass,
    mat('유리 반사', '#89afbf', { reflect: 0.72, rough: 0.32 }),
    mat('커튼', '#bbc7c8'),
    mat('쪽빛 유리', '#384861', { reflect: 0.62, rough: 0.23 }),
  ]
  const glow = (n, c, g) => mat(n, c, { glow: g, emission: c })
  const light = glow('전구', '#ffe196', 1.12),
    cyan = glow('청록 네온', '#39d6fc', 1.3),
    pink = glow('핑크 네온', '#ff487a', 1.28)
  const walls = [
    mat('회벽', '#e9d5bb'),
    mat('테라코타', '#c37d6a'),
    mat('크림', '#f6e2bb'),
    mat('청회색', '#8e9aa7'),
    mat('연보라', '#c6b6b7'),
  ]
  walls[1].image = texture('brick')
  const night = index === 2
  const windowMat = () =>
    rand() < (night ? 0.49 : 0.1) ? (rand() > 0.2 ? light : cyan) : panes[Math.floor(rand() * panes.length)]
  function tree(x, z, h, y = 0, pine = false) {
    group(pine ? '전나무' : '가로수', false)
    tube(bark, x, y + h * 0.29, z, h * 0.057, h * 0.58, h * 0.057)
    if (pine) {
      for (let i = 0; i < 4; i++) {
        const width = h * (0.54 - i * 0.09)
        piece(
          cone,
          leaf[[3, 0, 1, 0][i]],
          x,
          y + h * (0.38 + i * 0.155),
          z,
          width,
          h * 0.48,
          width,
          0,
          0,
          i * 0.67,
        )
        for (let k = 0; k < 9; k++) {
          const a = (k * PI * 2) / 9
          piece(
            cluster,
            sprigs[i % 2 ? 0 : 3],
            x + Math.sin(a) * width * 0.31,
            y + h * (0.25 + i * 0.155),
            z + Math.cos(a) * width * 0.31,
            width * 0.55,
            h * 0.29,
            1,
            k * 0.14,
            -0.51,
            a,
          )
        }
      }
      return
    }
    for (let i = 0; i < 8; i++) {
      const ax = rand() * PI * 2,
        dx = h * 0.17 * Math.cos(ax),
        dz = h * 0.17 * Math.sin(ax),
        cy = y + (0.56 + rand() * 0.28) * h
      rod(bark, V(x, y + 0.31 * h, z), V(x + dx, cy, z + dz), h * 0.022)
      for (let j = 0; j < 6; j++) {
        const q = rand() * h * 0.049 + h * 0.06
        piece(
          rock,
          leaf[j === 0 ? 3 : j === 5 ? 2 : i % 2],
          x + dx + (rand() - 0.5) * h * 0.25,
          cy + j * h * 0.022,
          z + dz + (rand() - 0.5) * h * 0.24,
          q,
          q * 0.85,
          q * 0.97,
          rand(),
          rand(),
          rand(),
        )
      }
      for (let j = 0; j < 31; j++) {
        const q = (0.19 + rand() * 0.12) * h,
          angle = rand() * 2 * PI
        piece(
          cluster,
          sprigs[j % 4],
          x + dx + Math.cos(angle) * h * 0.137,
          cy + h * (rand() * 0.24 - 0.04),
          z + dz + Math.sin(angle) * h * 0.137,
          q,
          q * 0.78,
          1,
          rand() * PI,
          rand() * 1.3 - 0.6,
          angle + PI * 0.5,
        )
      }
    }
  }
  function towers(aerial) {
    const count = aerial ? 6 : 4
    for (let i = -count; i <= count; i++)
      for (let j = -4; j <= (aerial ? 2 : -2); j++) {
        const x = i * 8.5 + (aerial ? 0 : 4.25),
          z = j * 9 + (aerial ? 0 : -29)
        const h = 5 + Math.floor(rand() * (aerial ? 16 : 12)),
          w = 4 + rand() * 2
        group('업무동 ' + (scene.objects.length + 1))
        const wall = walls[Math.floor(rand() * 5)]
        b(wall, x, h, z, w, h * 2, 5.8)
        b(stone, x, h * 2 + 0.13, z, w + 0.32, 0.26, 6.1)
        b(metal, x + 0.54, h * 2 + 0.7, z, 2.45, 1.25, 2.7)
        for (let k = 0; k < 3; k++) b(stone, x - w * 0.3, h * 2 + 0.46, z - 1.5 + k * 1.2, 1.02, 0.62, 0.85)
        if (rand() > 0.6) {
          tube(metal, x, h * 2 + 2.5, z, 0.08, 3, 0.08)
          piece(globe, pink, x, h * 2 + 4, z, 0.15, 0.15, 0.15)
        }
        for (let f = 0; f < h; f++) {
          for (let l = 0; l < 3; l++) {
            b(windowMat(), x + (l - 1) * w * 0.309, f * 2 + 1, z + 2.925, w * 0.274, 1.4, 0.11)
            if (aerial)
              for (const side of [1, -1])
                b(windowMat(), x + side * (w * 0.5 + 0.015), f * 2 + 1, z + (l - 1) * 1.78, 0.12, 1.42, 1.51)
          }
        }
      }
  }
  function street() {
    const narrow = index === 5,
      r = narrow ? 1.6 : 3.55
    group('도로와 횡단보도')
    b(road, 0, -0.2, -19, 42, 0.4, 83)
    if (!narrow) {
      for (let i = -7; i < 4; i++) if (i !== 0) b(white, 0, 0.008, i * 4 + 1.5, 0.096, 0.016, 2.12)
      for (let i = -4; i <= 4; i++) b(white, i * 0.72, 0.009, 1.6, 0.42, 0.018, 2.28)
      b(white, 1.74, 0.012, 3.52, 3.12, 0.024, 0.23)
      tube(metal, -1.6, 0.019, 4.15, 1, 0.022, 1)
    }
    const names = [
      '연화서점',
      '봄날약국',
      '커피공방',
      '사진관',
      '음반가게',
      '라멘',
      '세탁소',
      '꽃집',
      '유리상점',
      '편의점',
    ]
    const shop = [
      '#286d74',
      '#d77350',
      '#254560',
      '#af4957',
      '#4e616c',
      '#bb4a3f',
      '#4f718d',
      '#47684e',
      '#b06b55',
      '#4c968e',
    ]
    for (const side of [-1, 1]) {
      group('보도와 경계석')
      b(tiles, side * (r + 1.2), 0.066, -12, 2.4, 0.132, 54)
      b(amber, side * (r - 0.26), 0.009, -12, 0.08, 0.018, 54)
      for (let i = -36; i < 15; i++) {
        b(stone, side * (r + 0.1), 0.09, i, 0.2, 0.18, 0.992)
        if (!narrow) b(white, side * (r + 2.25), 0.148, i, 0.07, 0.03, 0.88)
      }
      for (let j = 0; j < 7; j++) {
        const k = (2 * j + (side + 1) / 2) % 10,
          z = 6.4 - j * 6.35,
          x = r + 2.35
        const wall = walls[(k + 1) % 5],
          store = mat(names[k], shop[k])
        const sign = mat(names[k] + ' 간판', '#ffffff', {
          image: label(names[k], shop[k], '#fff3d8', false),
          flip: true,
          glow: night ? 0.33 : 0.07,
          emission: shop[k],
        })
        const vertical = mat(names[k] + ' 돌출 간판', '#ffffff', {
          image: label(names[k], '#fff0d8', shop[k], true),
          flip: true,
          glow: night ? 0.27 : 0.025,
          emission: '#ffdda9',
        })
        group(names[k] + ' · 건물 ' + (j + 1))
        const floors = 1 + Math.floor(rand() * 3),
          h = 3.8 + floors * 2.95
        const facade = (m, depth, y, along, w, high, thick) =>
          b(m, side * (x - depth), y, z + along, w, high, thick, 0, 0, side < 0 ? PI * 0.5 : -PI * 0.5)
        b(wall, side * (x + 3.4), h / 2, z, 6.8, h, 6.08)
        for (let f = 0; f < floors; f++) {
          const y = 5.25 + f * 2.95
          facade(stone, 0.067, y - 1.35, 0, 6.2, 0.12, 0.19)
          for (let a = -1; a <= 1; a++) {
            facade(metal, 0.066, y, a * 1.92, 1.59, 1.98, 0.16)
            facade(windowMat(), 0.158, y, a * 1.92, 1.43, 1.78, 0.045)
            facade(white, 0.2, y, a * 1.92, 0.05, 1.8, 0.074)
            facade(white, 0.204, y + 0.48, a * 1.92, 1.5, 0.06, 0.068)
            facade(wall, 0.18, y - 0.99, a * 1.92, 1.8, 0.126, 0.42)
          }
          if ((k + f) % 3 === 1) {
            facade(stone, 0.5, y - 1.24, 0, 5.82, 0.17, 1)
            for (let n = -10; n <= 10; n++) facade(metal, 0.94, y - 0.72, n * 0.271, 0.038, 1, 0.038)
            facade(metal, 0.94, y - 0.23, 0, 5.64, 0.056, 0.057)
          }
          for (let i = 0; i < 3; i++) b(panes[0], side * (x + 1 + i * 1.9), y, z + 3.055, 1.3, 1.52, 0.082)
        }
        facade(white, 0.06, h, 0, 6.33, 0.28, 0.42)
        b(stone, side * (x + 2.3), h + 0.51, z, 2.5, 1.23, 3.1)
        tube(metal, side * (x + 1), h + 1.56, z - 1, 0.052, 3.1, 0.052)
        for (let i = 0; i < 3; i++) b(wire, side * (x + 1), h + 3 - i * 0.225, z - 1, 1.5, 0.034, 0.037)
        facade(store, 0.095, 1.85, 0, 6, 3.66, 0.23)
        for (let a = -2; a <= 2; a++) {
          facade(a === 1 ? glass : panes[3], 0.221, 1.56, a * 1.1, 1.02, 2.48, 0.078)
          facade(metal, 0.292, 2.23, a * 1.1, 1.08, 0.08, 0.084)
          facade(night ? (k % 2 ? cyan : pink) : light, 0.29, 2.5, a * 1.1, 0.83, 0.074, 0.045)
          if (a !== 1)
            for (let q = 0; q < 4; q++)
              facade([wood, white, red, amber][q], 0.275, 0.52 + q * 0.19, a * 1.1, 0.91, 0.124, 0.079)
        }
        facade(sign, 0.25, 3.38, 0, 5.82, 0.95, 0.45)
        for (let q = -6; q <= 6; q++) {
          b(
            q % 2 ? store : k % 2 ? white : store,
            side * (x + 0.73),
            2.75,
            z + q * 0.447,
            1.15,
            0.09,
            0.443,
            side * 0.19,
          )
          b(q % 2 ? store : k % 2 ? white : store, side * (x + 1.27), 2.54, z + q * 0.447, 0.085, 0.23, 0.444)
        }
        b(vertical, side * (x - 0.72), 4.52, z + 2.56, 0.85, 2.93, 0.24)
        b(night ? (k % 2 ? pink : cyan) : store, side * (x - 1.18), 4.52, z + 2.56, 0.063, 3.04, 0.27)
        if (k % 2 === 0) {
          b(stone, side * (x - 0.55), 0.43, z - 2.26, 0.91, 0.57, 1.12)
          for (let p = 0; p < 8; p++)
            piece(
              rock,
              leaf[p % 3],
              side * (x - 0.55) + rand() * 0.54 - 0.27,
              0.83 + rand() * 0.18,
              z - 2.62 + rand() * 0.8,
              0.45,
              0.49,
              0.46,
            )
        }
      }
      group('전신주와 가공선')
      const X = side * (r + 0.43)
      for (let i = 0; i < 4; i++) {
        const z = 3.94 - 10 * i + (side === 1 ? 3.4 : 0)
        tube(metal, X, 4.6, z, 0.195, 9.2, 0.195)
        for (let n = 0; n <= 4; n++) tube(n % 2 ? wire : amber, X, 1 + n * 0.16, z, 0.217, 0.16, 0.217)
        for (let q = 0; q < 2; q++) b(metal, X, 7.62 + q * 1.12, z, 1.66, 0.119, 0.11)
        tube(stone, X + 0.25, 6.74, z, 0.47, 1.03, 0.47)
        for (let q = 0; q < 3; q++) {
          const ax = X + 0.65 * (q - 1)
          tube(white, ax, 8.93, z, 0.109, 0.32, 0.109)
          if (i < 3) cable(V(ax, 9, z), V(ax, 9, z - 10), 0.59 + q * 0.062)
        }
        if (i < 3) cable(V(X, 7.62, z), V(X, 7.62, z - 10), 0.93)
        rod(metal, V(X, 4.33, z), V(X - side * 0.98, 4.8, z), 0.093)
        b(metal, X - side, z * 0 + 4.79, z, 0.93, 0.15, 0.43)
        b(light, X - side, 4.69, z, 0.73, 0.08, 0.34)
        if (side < 0 && i % 2 === 0)
          for (let k = 0; k < 3; k++) cable(V(X, 7.6, z), V(-X, 7.6, z + 3.4), 1.19 + k * 0.19)
      }
      if (!narrow)
        for (let j = 0; j < 4; j++)
          tree(side * (r + 0.8), -1.94 - j * 8.5 + (side < 0 ? 3.4 : 0), 3.56 + rand() * 0.9, 0.14)
    }
    group('교통 신호')
    if (!narrow) {
      tube(metal, -r - 0.2, 2.68, -0.61, 0.137, 5.36, 0.137)
      b(metal, -2.42, 5.18, -0.61, 3.26, 0.125, 0.148)
      b(dark, -1.67, 4.79, -0.61, 1.59, 0.62, 0.32)
      for (let i = 0; i < 3; i++)
        tube(i === 0 ? pink : metal, -2.17 + i * 0.49, 4.79, -0.41, 0.37, 0.133, 0.37, 0, PI / 2)
      for (let i = 0; i < 7; i++) {
        const z = -5 - i * 1.65
        tube(metal, r + 0.25, 0.58, z, 0.096, 1.04, 0.096)
        if (i > 0)
          for (let f = 0; f < 2; f++) b(white, r + 0.25, 0.55 + f * 0.45, z + 0.825, 0.074, 0.078, 1.62)
      }
    }
    towers(false)
    camera([narrow ? 0.5 : 1.84, narrow ? 1.74 : 2.22, 7.4], [-0.56, 3.03, -6.4], narrow ? 58 : 53)
    if (night)
      scene.lights = [
        lamp(-3.91, 2.5, 0, '#ff317d', 2.3, 7),
        lamp(4.1, 2.2, 2, '#10c8ff', 2.9, 8),
        lamp(-4, 3, -7, '#7b54ff', 3, 9),
      ]
  }
  function room(school) {
    group('바닥과 벽체')
    for (let i = 0; i < 26; i++) b(i % 3 ? wood : plank, 0, -0.051, -6.25 + i * 0.5, 10, 0.1, 0.495)
    b(walls[0], 0, 2.05, -6.55, 10.4, 4.1, 0.22)
    b(walls[0], 5.1, 2.05, 0, 0.22, 4.1, 13)
    b(white, 0, 4.16, 0, 10, 0.14, 13)
    b(stone, -5, 0.48, 0, 0.18, 0.96, 13)
    for (let i = -3; i <= 3; i++) {
      b(white, -5, 2.5, i * 2, 0.21, 3, 0.133)
      b(stone, -4.84, 2.93, i * 2, 0.18, 0.1, 2)
      b(panes[2], -5, 3.98, i * 2, 0.33, 0.41, 2)
    }
    b(white, -4.96, 0.99, 0, 0.44, 0.16, 13)
    for (let i = 0; i < 4; i++) tree(-8.1, i * 3.4 - 6, 6)
    group('천장 조명')
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        b(metal, i * 3, 4, j * 4, 1.9, 0.14, 0.51)
        b(light, i * 3, 3.92, j * 4, 1.73, 0.083, 0.35)
      }
    if (school) {
      group('칠판과 교탁')
      b(wood, 0, 2.14, -6.31, 7.19, 2.12, 0.19)
      b(mat('칠판', '#286159'), 0, 2.14, -6.19, 6.97, 1.95, 0.11)
      b(white, 0, 1.15, -6.09, 7.2, 0.07, 0.32)
      b(wood, 0, 0.63, -4.74, 1.72, 1.22, 0.83)
      b(plank, 0, 1.27, -4.74, 1.91, 0.11, 0.99)
      tube(wire, 0, 3.59, -6.31, 0.57, 0.14, 0.57, 0, PI * 0.5)
      tube(white, 0, 3.59, -6.23, 0.505, 0.09, 0.505, 0, PI * 0.5)
      b(dark, 0.035, 3.63, -6.17, 0.032, 0.211, 0.02, -0.38)
      b(dark, -0.087, 3.58, -6.17, 0.21, 0.031, 0.02, 0.26)
      for (let i = -2; i <= 2; i++)
        for (let j = -2; j <= 2; j++) {
          const x = i * 1.77,
            z = 0.16 + j * 1.85
          group('책걸상 ' + (i * 5 + j + 13))
          b(plank, x, 0.84, z, 1.14, 0.081, 0.67)
          b(wood, x, 0.68, z + 0.01, 1.03, 0.24, 0.55)
          for (const side of [-1, 1]) {
            for (const q of [-1, 1]) {
              tube(metal, x + 0.45 * side, 0.4, z + q * 0.23, 0.055, 0.79, 0.055)
              tube(metal, x + side * 0.255, 0.237, z + 0.74 + 0.22 * q, 0.052, 0.47, 0.052)
            }
            tube(metal, x + 0.26 * side, 0.73, z + 0.99, 0.05, 0.66, 0.05)
          }
          b(wood, x, 0.497, z + 0.74, 0.61, 0.065, 0.55)
          b(plank, x, 0.95, z + 1, 0.62, 0.27, 0.074)
          if (rand() < 0.6)
            b(walls[Math.floor(rand() * 4)], x - 0.16, 0.917, z, 0.39, 0.058, 0.47, 0, 0, rand() * 0.52)
        }
    } else {
      for (let i = 0; i < 5; i++) {
        const x = i * 1.85 - 3.71
        group('책장 ' + (i + 1))
        b(wood, x, 1.76, -6.1, 1.82, 3.52, 0.56)
        for (let j = 0; j < 6; j++) {
          b(plank, x, j * 0.54 + 0.1, -5.78, 1.83, 0.079, 0.59)
          for (let q = 0; q < 14; q++) {
            const h = 0.21 + rand() * 0.24
            b(
              [walls[2], red, stone, metal, glass, wood][Math.floor(rand() * 6)],
              x + q * 0.118 - 0.78,
              0.14 + h * 0.5 + j * 0.54,
              -5.73,
              0.107,
              h,
              0.32,
            )
          }
        }
      }
      group('독서 테이블')
      b(wood, 0, 0.92, -2, 4.2, 0.18, 1.83)
      for (const x of [-1.82, 1.82])
        for (const z of [-1, 1]) b(wood, x, 0.48, -2 + z * 0.71, 0.17, 0.96, 0.17)
      for (let i = -1; i < 2; i++) {
        tube(metal, i * 1.4, 1.36, -2, 0.05, 0.74, 0.05)
        tube(metal, i * 1.4, 1.05, -2, 0.36, 0.08, 0.36)
        piece(cone, light, i * 1.4, 1.82, -2, 0.76, 0.56, 0.76)
        b(white, i * 1.4, 1.04, -1.48, 0.64, 0.06, 0.37, 0, 0, 0.16)
      }
      for (let i = 0; i < 3; i++) {
        b(red, 3.71, 0.48, -3 + i * 1.57, 1.41, 0.68, 1.54)
        b(red, 4.33, 0.96, -3 + i * 1.57, 0.42, 1.35, 1.56)
      }
    }
    scene.lights = [
      lamp(-3, 3, -2, '#ffe0ae', 1.21, 7),
      lamp(1, 2.6, -2, school ? '#fff4d8' : '#ffa454', school ? 0.57 : 1.6, 5),
    ]
    camera(
      school ? [3.62, 2.05, 5.62] : [3, 2, 2.32],
      school ? [-0.8, 1.34, -3.4] : [-0.8, 1.3, -2.74],
      school ? 56 : 54,
    )
  }
  const plank = mat('상판', '#d8a368')
  function lake(castle) {
    group('수면과 섬', false)
    b(mat('물', '#487e98', { reflect: 0.85, rough: 0.16 }), 0, -0.22, -5, 120, 0.34, 119)
    for (let i = 0; i < 18; i++) {
      const x = (i % 2 ? 1 : -1) * (6 + rand() * 13),
        z = rand() * 40 - 30
      piece(rock, leaf[3], x, -1, z, 11, 4.5, 8)
      for (let j = 0; j < 5; j++) tree(x + rand() * 4 - 2, z + rand() * 4 - 2, 3 + rand() * 6, 0.55, true)
    }
    group('먼 산', false)
    for (let i = 0; i < 17; i++)
      piece(rock, panes[i % 3], i * 5 - 42, -2, -42 - rand() * 10, 24, 15 + rand() * 29, 21, 0, 0, rand())
    if (castle) {
      group('성벽')
      b(stone, 0, 3, -9, 19, 6, 5.8)
      for (let i = -8; i <= 8; i++) b(stone, i, 6.28, -6.4, 0.63, 0.92, 0.62)
      for (const [x, z, h] of [
        [-7, -6, 10],
        [7, -6, 10],
        [0, -9, 14],
        [-4, -12, 12],
        [4, -13, 16],
      ]) {
        group('첨탑')
        tube(stone, x, h * 0.5, z, 4, h, 4)
        for (let i = 0; i < 3; i++) tube(walls[0], x, h - 0.42 * i, z, 4.54 - i * 0.12, 0.18, 4.54 - i * 0.12)
        piece(cone, panes[3], x, h + 3, z, 4.82, 6, 4.82)
        tube(metal, x, h + 6.4, z, 0.065, 1.62, 0.065)
        b(red, x + 0.6, h + 6.7, z, 1.2, 0.61, 0.05)
        for (let i = -1; i <= 1; i++)
          b(light, x + i * 1.16, h - 2.4, z + 1.96 - Math.abs(i) * 0.43, 0.33, 1.48, 0.14)
      }
      group('관문과 다리')
      b(wood, 0, 1.7, -6, 3.2, 3.5, 0.4)
      tube(wood, 0, 3.37, -6, 3.2, 0.43, 3.2, 0, PI * 0.5)
      for (let j = 0; j < 18; j++) {
        b(stone, 0, 0.41, j - 5.7, 4, 0.69, 0.984)
        for (const side of [-1, 1]) {
          b(walls[0], side * 1.9, 1.05, j - 5.7, 0.39, 0.72, 0.988)
          if (j % 3 === 0) {
            b(stone, side * 1.9, 1.25, j - 5.7, 0.56, 1.17, 0.61)
            piece(globe, light, side * 1.9, 2.07, j - 5.7, 0.51, 0.55, 0.51)
          }
        }
      }
      camera([1.41, 2.84, 10.62], [0, 5.54, -6], 60)
    } else {
      group('나무 부두')
      for (let i = 0; i <= 21; i++) b(i % 3 ? wood : plank, 0, 0.35, 1 + i * 0.41, 3.16, 0.16, 0.4)
      for (let i = 0; i < 4; i++)
        for (let sign of [-1, 1]) tube(bark, sign * 1.39, 0.46, 1.4 + i * 2.6, 0.25, 1.8, 0.25)
      camera([1, 2.12, 8.71], [0, 2, -6], 58)
    }
  }
  if (index === 1) {
    group('도시 가로망')
    b(road, 0, -0.1, -8, 130, 0.2, 91)
    for (let x = -6; x <= 6; x++) b(white, x * 8.5 + 4.25, 0.01, -8, 0.114, 0.02, 90)
    towers(true)
    camera([15, 49, 23], [-2, 10, -6], 57)
  } else if (index === 3 || index === 4) room(index === 3)
  else if (index > 5) lake(index === 7)
  else street()
  return scene.finish()
}
export function lamp(x, y, z, color = '#ffdbac', power = 2, range = 8) {
  return { x, y, z, color, power, range, spot: false, azimuth: 0, elevation: -75, cone: 32 }
}
