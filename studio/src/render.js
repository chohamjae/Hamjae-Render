import { Vector3, Vector4, Matrix4, PerspectiveCamera, OrthographicCamera, MathUtils } from 'three'
import { rgb, identity } from './model.js'
import meshVS from './shaders/mesh.vert.glsl'
import meshFS from './shaders/mesh.frag.glsl'
import lensShader from './shaders/lens.glsl'
import reproject from './shaders/reproject.glsl'
import screen from './shaders/screen.vert.glsl'
import common from './shaders/common.glsl'
import masks from './shaders/masks.glsl'
import blur from './shaders/blur.glsl'
import composite from './shaders/composite.glsl'
import finish from './shaders/finish.glsl'

const vec = (a) => new Vector3(...a),
  rad = MathUtils.degToRad
function direction(az, el) {
  return new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
}
const vp = (c) => new Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)

function shader(gl, vertex, fragment) {
  const program = gl.createProgram()
  for (const [type, text] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, text)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
    gl.attachShader(program, s)
    gl.deleteShader(s)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  const uniforms = []
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const u = gl.getActiveUniform(program, i)
    uniforms.push({ name: u.name.split('[')[0], loc: gl.getUniformLocation(program, u.name), type: u.type })
  }
  return (values) => {
    gl.useProgram(program)
    let slot = 0
    for (const { loc, type, name } of uniforms) {
      const v = values[name]
      if (v === undefined) throw Error('셰이더 입력 누락 · ' + name)
      switch (type) {
        case gl.FLOAT_MAT4:
          gl.uniformMatrix4fv(loc, false, v.elements)
          break
        case gl.FLOAT_VEC2:
          gl.uniform2fv(loc, v)
          break
        case gl.FLOAT_VEC3:
          gl.uniform3fv(loc, v)
          break
        case gl.FLOAT_VEC4:
          gl.uniform4fv(loc, v)
          break
        case gl.BOOL:
        case gl.INT:
          gl.uniform1i(loc, Number(v))
          break
        case gl.FLOAT:
          gl.uniform1f(loc, v)
          break
        case gl.SAMPLER_2D:
          gl.activeTexture(gl.TEXTURE0 + slot)
          gl.bindTexture(gl.TEXTURE_2D, v)
          gl.uniform1i(loc, slot++)
          break
        default:
          throw Error(name)
      }
    }
  }
}
const edgeVS = `#version 300 es
layout(location=0) in vec3 pos;
uniform mat4 vp;
void main(){gl_Position=vp*vec4(pos,1.);gl_Position.z-=0.000004*gl_Position.w;}`
const edgeFS = `#version 300 es
precision highp float;
out vec4 outMask;
void main(){outMask=vec4(1.);}`
function target(gl, w, h, count, depth = false, linear = false) {
  const fb = gl.createFramebuffer(),
    tex = []
  const own = depth === true
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
  function attach(slot, isDepth) {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texStorage2D(gl.TEXTURE_2D, 1, isDepth ? gl.DEPTH_COMPONENT24 : gl.RGBA8, w, h)
    for (const pname of [gl.TEXTURE_MAG_FILTER, gl.TEXTURE_MIN_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, pname, !isDepth && linear ? gl.LINEAR : gl.NEAREST)
    for (const pname of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, pname, gl.CLAMP_TO_EDGE)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, slot, gl.TEXTURE_2D, t, 0)
    return t
  }
  for (let i = 0; i < count; i++) tex.push(attach(gl.COLOR_ATTACHMENT0 + i, false))
  if (own) depth = attach(gl.DEPTH_ATTACHMENT, true)
  else if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0)
  gl.drawBuffers(count ? tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE])
  if (!count) gl.readBuffer(gl.NONE)
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw Error('렌더 타깃 할당 실패 · 해상도를 낮춰 주세요.')
  return {
    fb,
    w,
    h,
    tex,
    depth,
    bind() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
      gl.viewport(0, 0, w, h)
    },
    dispose() {
      for (const t of tex) gl.deleteTexture(t)
      if (own) gl.deleteTexture(depth)
      gl.deleteFramebuffer(fb)
    },
  }
}
function picture(gl, img, flip) {
  const t = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, t)
  if (img) {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!flip)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  } else
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([255, 255, 255, 255]),
    )
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  const ext = gl.getExtension('EXT_texture_filter_anisotropic')
  if (ext)
    gl.texParameterf(
      gl.TEXTURE_2D,
      ext.TEXTURE_MAX_ANISOTROPY_EXT,
      Math.min(4, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)),
    )
  return t
}
function batches(gl, scene) {
  const buffers = [],
    vaos = [],
    textures = new Map(),
    groups = new Map(),
    geometry = new Map(),
    edges = new Map(),
    lines = []
  function buffer(type, data) {
    const b = gl.createBuffer()
    buffers.push(b)
    gl.bindBuffer(type, b)
    gl.bufferData(type, data, gl.STATIC_DRAW)
    return b
  }
  function vao() {
    const v = gl.createVertexArray()
    vaos.push(v)
    gl.bindVertexArray(v)
    return v
  }
  for (const o of scene.objects) {
    if (o.edges?.length) {
      if (!edges.has(o.edges)) {
        const v = vao()
        buffer(gl.ARRAY_BUFFER, o.edges)
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
        gl.enableVertexAttribArray(0)
        edges.set(o.edges, v)
      }
      lines.push({ o, vao: edges.get(o.edges) })
    }
    for (const p of o.parts) {
      const { geo, mat } = p
      if (!textures.has(mat.image)) textures.set(mat.image, picture(gl, mat.image, mat.flip))
      const key = [geo.id, p.start || 0, p.count || 0, mat.image ? mat.id : 0].join('/')
      if (!groups.has(key)) {
        const v = vao()
        if (!geometry.has(geo)) {
          const attrs = ['position', 'normal', 'uv'].map((k) => {
            const attr = geo.getAttribute(k)
            if (!attr) return null
            const arr =
              attr.array instanceof Float32Array && !attr.isInterleavedBufferAttribute
                ? attr.array
                : Float32Array.from({ length: attr.count * attr.itemSize }, (_, i) =>
                    attr.getComponent(Math.floor(i / attr.itemSize), i % attr.itemSize),
                  )
            return buffer(gl.ARRAY_BUFFER, arr)
          })
          const idx = geo.index ? buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(geo.index.array)) : null
          geometry.set(geo, { attrs, idx })
        }
        const { attrs, idx } = geometry.get(geo)
        attrs.forEach((b, i) => {
          if (!b) return
          gl.bindBuffer(gl.ARRAY_BUFFER, b)
          gl.vertexAttribPointer(i, i === 2 ? 2 : 3, gl.FLOAT, false, 0, 0)
          gl.enableVertexAttribArray(i)
        })
        if (idx) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx)
        const instance = buffer(gl.ARRAY_BUFFER, 128)
        for (let i = 0; i < 8; i++) {
          gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, 128, i * 16)
          gl.enableVertexAttribArray(i + 3)
          gl.vertexAttribDivisor(i + 3, 1)
        }
        groups.set(key, {
          vao: v,
          idx,
          instance,
          paint: textures.get(mat.image),
          items: [],
          start: p.start || 0,
          count: p.count ?? geo.index?.count ?? geo.attributes.position.count,
        })
      }
      groups.get(key).items.push({ o, p })
    }
  }
  gl.bindVertexArray(null)
  const temp = new Matrix4()
  function matrix(o, camera) {
    if (!o.billboard) return o.matrix
    const pos = new Vector3().setFromMatrixPosition(o.matrix)
    const scale = new Vector3().setFromMatrixScale(o.matrix)
    return new Matrix4()
      .makeRotationY(Math.atan2(camera.position.x - pos.x, camera.position.z - pos.z))
      .scale(scale)
      .setPosition(pos)
  }
  function update(cam) {
    let triangles = 0
    for (const group of groups.values()) {
      const data = (group.data ??= new Float32Array(group.items.length * 32))
      let k = 0
      for (const { o, p } of group.items) {
        if (!o.visible || p.mat.opacity <= 0) continue
        temp.multiplyMatrices(matrix(o, cam), p.local || identity)
        const det = temp.determinant()
        if (!det) continue
        const m = p.mat
        data.set(temp.elements, k)
        data.set([...rgb(m.color), m.opacity], k + 16)
        data.set(
          [o.id % 256, o.id >> 8, m.id % 256, (m.id >> 8) + (o.ink ? 0 : 128)].map((n) => n / 255),
          k + 20,
        )
        data.set([...rgb(m.emission).map((n) => (n * m.glow) / 4), m.reflect], k + 24)
        data.set([m.rough, m.cull ? 1 : 0, o.cast ? 1 : 0, Math.sign(det)], k + 28)
        k += 32
      }
      group.n = k / 32
      triangles += (group.count * group.n) / 3
      gl.bindBuffer(gl.ARRAY_BUFFER, group.instance)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
    }
    for (const l of lines) l.model = matrix(l.o, cam)
    return triangles
  }
  return {
    groups,
    lines,
    update,
    billboards: scene.objects.some((o) => o.billboard),
    dispose() {
      buffers.forEach((b) => gl.deleteBuffer(b))
      vaos.forEach((v) => gl.deleteVertexArray(v))
      textures.forEach((t) => gl.deleteTexture(t))
    },
  }
}
export function makeCamera(c, aspect) {
  const { dist, pitch, near, far, proj, roll } = c
  const ortho = proj === 'ortho',
    h = c.height * 0.5
  const camera = ortho
    ? new OrthographicCamera(-h * aspect, h * aspect, h, -h, near, far)
    : new PerspectiveCamera(c.fov, aspect, near, far)
  const yaw = proj === 'one' ? Math.round(c.yaw / (Math.PI / 2)) * (Math.PI / 2) : c.yaw
  const eye = direction(yaw, pitch).multiplyScalar(dist).add(vec(c.target))
  camera.position.copy(eye)
  if (proj === 'two' || proj === 'one') {
    camera.lookAt(eye.clone().sub(direction(yaw, 0)))
    camera.projectionMatrix.elements[9] = -Math.tan(pitch) / Math.tan(rad(c.fov * 0.5))
  } else camera.lookAt(vec(c.target))
  camera.rotateZ(rad(roll))
  camera.updateMatrixWorld()
  return camera
}
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas
    const g = (this.gl = canvas.getContext('webgl2', {
      antialias: false,
      preserveDrawingBuffer: true,
      premultipliedAlpha: false,
      depth: false,
    }))
    if (!g) throw Error('WebGL2를 사용할 수 없습니다. 현재 브라우저의 그래픽 지원 상태를 확인하세요.')
    this.mesh = shader(g, meshVS, meshFS)
    this.edge = shader(g, edgeVS, edgeFS)
    const header =
      '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n'
    this.warp = shader(g, screen, header + lensShader + reproject)
    const lib = common.replace('in vec2 uv;', lensShader + '\nin vec2 uv;')
    for (const [name, text] of Object.entries({ masks, blur, composite, finish }))
      this[name] = shader(g, screen, lib + text)
    g.clearColor(0, 0, 0, 0)
    g.disable(g.DITHER)
  }
  setScene(scene) {
    const next = batches(this.gl, scene)
    this.batch?.dispose()
    this.batch = next
    this.scene = scene
    this.invalidate()
  }
  invalidate() {
    this.changed = true
    this.geometryKey = null
    this.lightKey = null
  }
  resize(w, h, size) {
    const gl = this.gl
    if (
      w > gl.getParameter(gl.MAX_TEXTURE_SIZE) ||
      h > gl.getParameter(gl.MAX_TEXTURE_SIZE) ||
      w * h > 9400000
    )
      throw Error('출력 크기가 그래픽 메모리 한도를 넘습니다.')
    if (this.g?.w !== w || this.g?.h !== h) {
      for (const key of ['g', 'edgeMap', 'fx', 'color', 'ping', 'pong']) this[key]?.dispose()
      this.canvas.width = w
      this.canvas.height = h
      this.g = target(gl, w, h, 4, true)
      this.edgeMap = target(gl, w, h, 1, this.g.depth)
      this.fx = target(gl, w, h, 1)
      this.color = target(gl, w, h, 1, false, true)
      const half = () => target(gl, Math.ceil(w / 3), Math.ceil(h / 3), 1, false, true)
      this.ping = half()
      this.pong = half()
      this.geometryKey = null
    }
    if (this.light?.w !== size) {
      this.light?.dispose()
      this.light = target(gl, size, size, 0, true)
      this.lightKey = null
    }
  }
  drawGeometry(dst, vp, shadowPass, tile) {
    const gl = this.gl
    dst.bind()
    if (tile) gl.viewport(...tile)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.depthFunc(gl.LESS)
    gl.clear(gl.DEPTH_BUFFER_BIT | (shadowPass ? 0 : gl.COLOR_BUFFER_BIT))
    for (const b of this.batch.groups.values()) {
      if (!b.n) continue
      this.mesh({ vp, shadowPass, paint: b.paint })
      gl.bindVertexArray(b.vao)
      if (b.idx) gl.drawElementsInstanced(gl.TRIANGLES, b.count, gl.UNSIGNED_INT, b.start * 4, b.n)
      else gl.drawArraysInstanced(gl.TRIANGLES, b.start, b.count, b.n)
      this.calls++
    }
    gl.bindVertexArray(null)
    gl.disable(gl.DEPTH_TEST)
  }
  drawScreen(dst, program, u) {
    const gl = this.gl
    if (dst) dst.bind()
    else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    }
    program(u)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.calls++
  }
  drawView(g, edgeTarget, matrix, rawEdges, tile) {
    const gl = this.gl
    this.drawGeometry(g, matrix, false, tile)
    edgeTarget.bind()
    if (tile) gl.viewport(...tile)
    gl.clear(gl.COLOR_BUFFER_BIT)
    if (rawEdges) {
      gl.enable(gl.DEPTH_TEST)
      gl.depthFunc(gl.LEQUAL)
      gl.depthMask(false)
      for (const l of this.batch.lines) {
        if (!l.o.visible || !l.o.ink) continue
        this.edge({ vp: new Matrix4().multiplyMatrices(matrix, l.model) })
        gl.bindVertexArray(l.vao)
        gl.drawArrays(gl.LINES, 0, l.o.edges.length / 3)
        this.calls++
      }
      gl.bindVertexArray(null)
      gl.depthMask(true)
      gl.disable(gl.DEPTH_TEST)
    }
  }
  freeAtlas() {
    this.atlas?.dispose()
    this.atlasInk?.dispose()
    this.atlas = this.atlasInk = null
  }
  drawLens(camera, c, w, h, lens, arc, rawEdges) {
    const gl = this.gl
    const size = Math.min(
      1280,
      Math.max(128, Math.ceil(2.4 * (lens === 1 ? w / arc : Math.min(w, h) / Math.PI))),
    )
    if (this.atlas?.w !== size * 3) {
      this.freeAtlas()
      this.atlas = target(gl, size * 3, size * 2, 4, true)
      this.atlasInk = target(gl, size * 3, size * 2, 1, this.atlas.depth)
    }
    const face = new PerspectiveCamera(90, 1, c.near * 0.56, c.far)
    face.position.copy(camera.position)
    gl.enable(gl.SCISSOR_TEST)
    for (let i = 0; i < 6; i++) {
      const tile = [(i % 3) * size, Math.floor(i / 3) * size, size, size]
      face.quaternion.copy(camera.quaternion)
      if (i < 4) face.rotateY((-i * Math.PI) / 2)
      else face.rotateX(i === 4 ? Math.PI / 2 : -Math.PI / 2)
      face.updateMatrixWorld()
      gl.scissor(...tile)
      this.drawView(this.atlas, this.atlasInk, vp(face), rawEdges, tile)
    }
    gl.disable(gl.SCISSOR_TEST)
    const [albedo, normals, ids, emit] = this.atlas.tex
    const u = {
      cameraWorld: camera.matrixWorld,
      albedo,
      normals,
      ids,
      emit,
      depth: this.atlas.depth,
      sourceInk: this.atlasInk.tex[0],
      inkOnly: false,
      nearZ: c.near,
      farZ: c.far,
      px: [1 / w, 1 / h],
      lens,
      arc,
    }
    this.g.bind()
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.depthFunc(gl.ALWAYS)
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT)
    this.drawScreen(this.g, this.warp, u)
    gl.disable(gl.DEPTH_TEST)
    this.edgeMap.bind()
    gl.clear(gl.COLOR_BUFFER_BIT)
    if (rawEdges && this.batch.lines.length) this.drawScreen(this.edgeMap, this.warp, { ...u, inkOnly: true })
    gl.depthFunc(gl.LESS)
  }
  prepare({ cam: c, style: s, layers, lights }, w, h) {
    this.calls = 0
    const gl = this.gl,
      scene = this.scene,
      radius = scene.radius
    this.resize(w, h, s.shadowSize)
    const camera = (this.camera = makeCamera(c, w / h))
    const lens = { cylinder: 1, five: 2, fish: 3 }[c.proj] || 0
    const arc = rad(lens === 1 ? (c.panorama ?? 360) : (c.fishAngle ?? 187))
    const matrix = vp(camera),
      sun = direction(rad(s.azimuth), rad(s.elevation))
    const sunCam = new OrthographicCamera(-radius, radius, radius, -radius, 0.01, 4 * radius + 0.1)
    sunCam.position.copy(vec(scene.center)).addScaledVector(sun, 2 * radius + 0.01)
    sunCam.lookAt(vec(scene.center))
    sunCam.updateMatrixWorld()
    const sunVP = vp(sunCam)
    const key = JSON.stringify([c, w, h, s.rawEdges]),
      lightKey = JSON.stringify([s.cast, s.azimuth, s.elevation, s.shadowSize])
    const moved = key !== this.geometryKey
    if (this.changed || (this.batch.billboards && moved)) {
      this.triangles = this.batch.update(camera)
      this.changed = false
      this.lightKey = null
    }
    if (this.lightKey !== lightKey) {
      if (s.cast) this.drawGeometry(this.light, sunVP, true)
      this.lightKey = lightKey
      this.maskKey = null
    }
    if (moved) {
      if (lens) this.drawLens(camera, c, w, h, lens, arc, s.rawEdges)
      else {
        this.freeAtlas()
        this.drawView(this.g, this.edgeMap, matrix, s.rawEdges)
      }
      this.geometryKey = key
      this.maskKey = null
      this.bloomKey = null
    }
    const [albedo, normals, ids, emit] = this.g.tex
    const p = new Vector4(sun.x, sun.y, sun.z, 0).applyMatrix4(matrix)
    const u = (this.u = {
      ...s,
      shadowsOn: s.cast,
      lens,
      arc,
      cameraWorld: camera.matrixWorld,
      albedo,
      normals,
      ids,
      emit,
      depth: this.g.depth,
      shadow: this.light.depth,
      sourceInk: this.edgeMap.tex[0],
      masks: this.fx.tex[0],
      beauty: this.color.tex[0],
      blurTex: this.pong.tex[0],
      invVP: matrix.clone().invert(),
      sunVP,
      eye: camera.position.toArray(),
      forward: camera.getWorldDirection(new Vector3()).toArray(),
      sunDir: sun.toArray(),
      sunUV: [(p.x / p.w) * 0.5 + 0.5, (p.y / p.w) * 0.5 + 0.5],
      sunVisible: !lens && p.w > 0 && Math.max(Math.abs(p.x), Math.abs(p.y)) < p.w ? 1 : 0,
      shadowPixel: [1 / s.shadowSize, 1 / s.shadowSize],
      px: [1 / w, 1 / h],
      radius,
      nearZ: c.near,
      farZ: c.far,
      ortho: c.proj === 'ortho',
      threshold: Math.cos(rad(s.angle)),
      focus: c.focus,
      aperture: c.aperture,
      layer: layers.flatMap((l) => [l.id, l.visible ? l.opacity : 0, l.mode, 0]),
      lampCount: lights.length,
      lampPos: new Float32Array(32),
      lampAxis: new Float32Array(32),
      lampRgb: new Float32Array(32),
    })
    for (const k of ['sky', 'sunColor', 'ambientColor', 'tint', 'horizon', 'fogColor', 'ink', 'fineInk'])
      u[k] = rgb(s[k])
    lights.forEach((l, i) => {
      u.lampPos.set([l.x, l.y, l.z, l.range], i * 4)
      u.lampRgb.set([...rgb(l.color), l.power], i * 4)
      u.lampAxis.set(
        [...direction(rad(l.azimuth), rad(l.elevation)).toArray(), l.spot ? Math.cos(rad(l.cone)) : -1],
        i * 4,
      )
    })
    const mk = JSON.stringify([s.ao, s.contact, s.angle, s.softness, s.objectLines, s.materialLines])
    if (this.maskKey !== mk) {
      this.drawScreen(this.fx, this.masks, u)
      this.maskKey = mk
    }
    const bk = JSON.stringify([s.bloom, s.glowPower, s.spread])
    if (this.bloomKey !== bk) {
      if (s.bloom * s.glowPower > 0) {
        this.drawScreen(this.ping, this.blur, {
          axis: [s.spread / w, 0],
          blurTex: emit,
          gain: s.glowPower * 4,
        })
        this.drawScreen(this.pong, this.blur, { axis: [0, s.spread / h], blurTex: this.ping.tex[0], gain: 1 })
      } else {
        this.pong.bind()
        gl.clear(gl.COLOR_BUFFER_BIT)
      }
      this.bloomKey = bk
    }
  }
  show(view = 0, compare = false) {
    const u = this.u
    u.view = view
    u.compare = compare
    this.drawScreen(this.color, this.composite, u)
    this.drawScreen(null, this.finish, { ...u, aa: u.aa && view < 12, aperture: view === 0 ? u.aperture : 0 })
  }
  pick(x, y) {
    const g = this.gl,
      v = new Uint8Array(4)
    this.g.bind()
    g.readBuffer(g.COLOR_ATTACHMENT2)
    g.readPixels(x, this.g.h - 1 - y, 1, 1, g.RGBA, g.UNSIGNED_BYTE, v)
    g.readBuffer(g.COLOR_ATTACHMENT0)
    g.bindFramebuffer(g.FRAMEBUFFER, null)
    return [v[0] + v[1] * 256, v[2] + (v[3] & 127) * 256]
  }
}
