import edgeVS from './shaders/edge.vert.glsl'
import edgeFS from './shaders/edge.frag.glsl'
import strokeVS from './shaders/stroke.vert.glsl'
import strokeFS from './shaders/stroke.frag.glsl'
import { createContext, detectCapabilities, compileProgram } from '../../src/rendering/gl.js'
import { planStudioTargets } from '../../src/rendering/renderTargetPlan.js'
import { createOrbitCamera } from '../../src/camera/orbitCamera.js'
import { Vector3, Vector4, Matrix4, PerspectiveCamera, OrthographicCamera, MathUtils } from 'three'
import { rgb, identity } from './model.js'
import { navigationMesh, previewVS, previewFS, previewBlit } from './navigation.js'
import meshVS from './shaders/mesh.vert.glsl'
import meshFS from './shaders/mesh.frag.glsl'
import lensShader from './shaders/lens.glsl'
import reproject from './shaders/reproject.glsl'
import screen from './shaders/screen.vert.glsl'
import common from './shaders/common.glsl'
import clean from './shaders/clean.glsl'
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
  const program = compileProgram(gl, vertex, fragment)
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
    lines = [],
    axes = []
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
        const instance = buffer(gl.ARRAY_BUFFER, 68)
        for (let i = 0; i < 4; i++) {
          gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 68, i * 16)
          gl.enableVertexAttribArray(i + 1)
          gl.vertexAttribDivisor(i + 1, 1)
        }
        gl.vertexAttribPointer(5, 1, gl.FLOAT, false, 68, 64)
        gl.enableVertexAttribArray(5)
        gl.vertexAttribDivisor(5, 1)
        const group = { vao: v, instance, count: o.edges.length / 3, items: [], dynamic: false }
        edges.set(o.edges, group)
        lines.push(group)
      }
      const group = edges.get(o.edges)
      group.items.push(o)
      if (o.billboard) group.dynamic = true
    }
    for (const p of o.parts) {
      if (p.axis !== undefined) axes.push({ o, p })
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
          const idx = geo.index
            ? buffer(
                gl.ELEMENT_ARRAY_BUFFER,
                geo.index.array instanceof Uint32Array ? geo.index.array : new Uint32Array(geo.index.array),
              )
            : null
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
      const group = groups.get(key)
      group.items.push({ o, p })
      if (o.billboard) group.dynamic = true
    }
  }
  const strokes = { n: 0 }
  if (axes.length) {
    strokes.vao = vao()
    strokes.data = new Float32Array(axes.length * 6)
    strokes.buffer = buffer(gl.ARRAY_BUFFER, strokes.data.byteLength)
    for (let i = 0; i < 2; i++) {
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, 12 * i)
      gl.enableVertexAttribArray(i)
      gl.vertexAttribDivisor(i, 1)
    }
  }
  gl.bindVertexArray(null)
  const temp = new Matrix4()
  const facing = scene.objects
    .filter((o) => o.billboard)
    .map((o) => ({
      o,
      pos: new Vector3().setFromMatrixPosition(o.matrix),
      scale: new Vector3().setFromMatrixScale(o.matrix),
    }))
  function update(cam, dynamicOnly = false, shadowOnly = false) {
    let triangles = 0
    for (const { o, pos, scale } of facing) {
      const matrix = (o.facingMatrix ??= new Matrix4())
      matrix
        .makeRotationY(Math.atan2(cam.position.x - pos.x, cam.position.z - pos.z))
        .scale(scale)
        .setPosition(pos)
    }
    for (const group of groups.values()) {
      if (dynamicOnly && !group.dynamic) continue
      const data = (group.data ??= new Float32Array(group.items.length * 32))
      let k = 0
      for (const { o, p } of group.items) {
        if (!o.visible || p.mat.opacity <= 0) continue
        temp.multiplyMatrices(o.facingMatrix || o.matrix, p.local || identity)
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
    if (axes.length && !dynamicOnly) {
      strokes.n = 0
      for (const { o, p } of axes) {
        if (!o.visible || !o.ink || p.mat.opacity < 0.999) continue
        const m = temp.multiplyMatrices(o.matrix, p.local).elements
        const k = strokes.n++ * 6
        for (let i = 0; i < 3; i++) {
          const half = m[p.axis * 4 + i] * 0.5
          strokes.data[k + i] = m[12 + i] - half
          strokes.data[k + 3 + i] = m[12 + i] + half
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, strokes.buffer)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, strokes.data)
    }
    if (!shadowOnly)
      for (const group of lines) {
        if (dynamicOnly && !group.dynamic) continue
        const data = (group.data ??= new Float32Array(group.items.length * 17))
        group.n = 0
        for (const o of group.items) {
          if (!o.visible || !o.ink) continue
          data.set((o.facingMatrix || o.matrix).elements, 17 * group.n)
          data[17 * group.n++ + 16] = o.id
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, group.instance)
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
      }
    return triangles
  }
  return {
    groups,
    lines,
    strokes,
    update,
    billboards: facing.length > 0,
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
  const eye = vec(createOrbitCamera({ yaw, pitch, distance: dist, target: c.target }).eye())
  camera.position.copy(eye)
  if (proj === 'two' || proj === 'one') {
    camera.lookAt(eye.clone().sub(direction(yaw, 0)))
    camera.projectionMatrix.elements[9] = -Math.tan(pitch) / Math.tan(rad(c.fov * 0.5))
  } else camera.lookAt(vec(c.target))
  camera.rotateZ(rad(roll))
  camera.updateMatrixWorld()
  return camera
}
// Allocate depth precision to the scene, preserving the user clipping plane.
// Only advance through empty space outside the full bounding sphere.
function fitDepth(camera, scene) {
  if (camera.isOrthographicCamera) return
  const front = vec(scene.center).sub(camera.position).dot(camera.getWorldDirection(new Vector3()))
  const safe = Math.min(camera.far * 0.9, (front - scene.clipRadius) * 0.95)
  if (safe > camera.near) {
    const offset = camera.projectionMatrix.elements[9]
    camera.near = safe
    camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[9] = offset
  }
}
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas
    const g = (this.gl = createContext(canvas, {
      alpha: true,
      antialias: false,
      preserveDrawingBuffer: true,
      premultipliedAlpha: false,
      depth: false,
    }))
    if (!g) throw Error('WebGL2를 사용할 수 없습니다. 현재 브라우저의 그래픽 지원 상태를 확인하세요.')
    this.capabilities = detectCapabilities(g)
    this.plan = planStudioTargets(this.capabilities)
    this.mesh = shader(g, meshVS, meshFS)
    this.previewProgram = shader(g, previewVS, previewFS)
    this.blit = shader(g, screen, previewBlit)
    this.previewVao = g.createVertexArray()
    this.previewBuffer = g.createBuffer()
    g.bindVertexArray(this.previewVao)
    g.bindBuffer(g.ARRAY_BUFFER, this.previewBuffer)
    for (let i = 0; i < 3; i++) {
      g.enableVertexAttribArray(i)
      g.vertexAttribPointer(i, 3, g.FLOAT, false, 36, i * 12)
    }
    g.bindVertexArray(null)
    this.edge = shader(g, edgeVS, edgeFS)
    this.stroke = shader(g, strokeVS, strokeFS)
    const header =
      '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n'
    this.warp = shader(g, screen, header + lensShader + reproject)
    const lib = common.replace('in vec2 uv;', lensShader + '\nin vec2 uv;')
    for (const [name, text] of Object.entries({ masks, clean, blur, composite, finish }))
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
    this.previewDirty = true
    this.changed = true
    this.geometryKey = null
    this.lightKey = null
  }
  warmPreview() {
    if (!this.previewDirty || !this.scene) return
    const data = navigationMesh(this.scene)
    const g = this.gl
    g.bindBuffer(g.ARRAY_BUFFER, this.previewBuffer)
    g.bufferData(g.ARRAY_BUFFER, data, g.STATIC_DRAW)
    this.previewCount = data.length / 9
    this.previewDirty = false
  }
  // Separate target keeps the full-resolution G-buffer and sun map alive while navigating.
  navigate({ cam: c, style: s }, w, h) {
    const g = this.gl
    this.warmPreview()
    if (!this.previewCount) return false
    const ratio = Math.min(1, Math.sqrt(370000 / (w * h)))
    const x = Math.max(1, Math.round(w * ratio)),
      y = Math.max(1, Math.round(h * ratio))
    if (this.preview?.w !== x || this.preview?.h !== y) {
      this.preview?.dispose()
      this.preview = target(g, x, y, 1, true, true)
    }
    const cam = (this.camera = makeCamera(c, w / h))
    fitDepth(cam, this.scene)
    this.preview.bind()
    g.enable(g.DEPTH_TEST)
    g.depthMask(true)
    g.depthFunc(g.LESS)
    g.clear(g.DEPTH_BUFFER_BIT | g.COLOR_BUFFER_BIT)
    this.previewProgram({
      vp: vp(cam),
      sunDir: direction(rad(s.azimuth), rad(s.elevation)).toArray(),
      sunColor: rgb(s.sunColor),
      ambientColor: rgb(s.ambientColor),
      ambient: s.ambient,
      power: s.power,
    })
    g.bindVertexArray(this.previewVao)
    g.drawArrays(g.TRIANGLES, 0, this.previewCount)
    g.bindVertexArray(null)
    g.disable(g.DEPTH_TEST)
    this.calls = 1
    this.drawScreen(null, this.blit, {
      photo: this.preview.tex[0],
      transparent: s.transparent,
      sky: rgb(s.sky),
      horizon: rgb(s.horizon),
    })
    return true
  }
  resize(w, h, size) {
    const gl = this.gl
    if (w > this.capabilities.maxTextureSize || h > this.capabilities.maxTextureSize || w * h > 9400000)
      throw Error('출력 크기가 그래픽 메모리 한도를 넘습니다.')
    if (this.canvas.width !== w / this.ss || this.canvas.height !== h / this.ss) {
      this.canvas.width = w / this.ss
      this.canvas.height = h / this.ss
    }
    if (this.g?.w !== w || this.g?.h !== h) {
      for (const key of ['g', 'edgeMap', 'fx', 'color', 'ping', 'pong', 'inkMap']) this[key]?.dispose()
      this.inkMap = null
      this.g = target(gl, w, h, this.plan.groups[0].length, true)
      this.edgeMap = target(gl, w, h, 1)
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
    this.drawEdges(g, edgeTarget, matrix, rawEdges, tile)
  }
  drawEdges(g, edgeTarget, matrix, rawEdges, tile) {
    const gl = this.gl
    edgeTarget.bind()
    if (tile) gl.viewport(...tile)
    gl.clear(gl.COLOR_BUFFER_BIT)
    this.strokeKey = null
    if (rawEdges) {
      this.edge({
        vp: matrix,
        invVP: matrix.clone().invert(),
        ids: g.tex[2],
        normals: g.tex[1],
        depth: g.depth,
        checkOwner: this.cleanEdges,
        viewport: tile || [0, 0, g.w, g.h],
        pixelScale: tile ? 2 / tile[3] : this.pixelScale,
      })
      for (const l of this.batch.lines) {
        if (!l.n) continue
        gl.bindVertexArray(l.vao)
        gl.drawArraysInstanced(gl.LINES, 0, l.count, l.n)
        this.calls++
      }
      gl.bindVertexArray(null)
    }
  }
  // Resolve the centre axes directly in output space. Even an empty cubemap
  // texel can lie on a visible cable. Preserve the red source-edge channel.
  drawStrokes(camera, matrix, lens, arc, width) {
    const gl = this.gl, strokes = this.batch.strokes
    if (!strokes.n || this.strokeKey === width) return
    this.edgeMap.bind()
    this.stroke({
      vp: matrix, cameraView: camera.matrixWorldInverse, lens, arc,
      size: [this.g.w, this.g.h], depth: this.g.depth,
      nearZ: camera.near, farZ: camera.far, halfWidth: width * 0.5,
    })
    gl.colorMask(false, true, false, false)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.MAX)
    gl.bindVertexArray(strokes.vao)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, lens ? 24 : 6, strokes.n)
    gl.bindVertexArray(null)
    gl.blendEquation(gl.FUNC_ADD)
    gl.disable(gl.BLEND)
    gl.colorMask(true, true, true, true)
    this.calls++
    this.strokeKey = width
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
      this.atlas = target(gl, size * 3, size * 2, this.plan.groups[0].length, true)
      this.atlasInk = target(gl, size * 3, size * 2, 1)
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
    const direct = !['cylinder', 'five', 'fish'].includes(c.proj)
    this.ss =
      s.lineStyle === 2 && w * h <= 2350000 && Math.max(w, h) * 2 <= this.capabilities.maxTextureSize ? 2 : 1
    w *= this.ss
    h *= this.ss
    this.resize(w, h, s.shadowSize)
    const camera = (this.camera = makeCamera(c, w / h))
    const lens = { cylinder: 1, five: 2, fish: 3 }[c.proj] || 0
    const arc = rad(lens === 1 ? (c.panorama ?? 360) : (c.fishAngle ?? 187))
    this.cleanEdges = s.lineStyle !== 0
    const rawEdges = s.lineStyle < 3 && s.rawEdges
    if (this.cleanEdges && direct) fitDepth(camera, scene)
    this.pixelScale = (camera.isOrthographicCamera ? c.height : 2 * Math.tan(rad(c.fov * 0.5))) / h
    const matrix = vp(camera),
      sun = direction(rad(s.azimuth), rad(s.elevation))
    const sunCam = new OrthographicCamera(-radius, radius, radius, -radius, 0.01, 4 * radius + 0.1)
    sunCam.position.copy(vec(scene.center)).addScaledVector(sun, 2 * radius + 0.01)
    sunCam.lookAt(vec(scene.center))
    sunCam.updateMatrixWorld()
    const sunVP = vp(sunCam)
    const key = JSON.stringify([c, w, h, lens && rawEdges, this.cleanEdges]),
      lightKey = JSON.stringify([s.cast, s.azimuth, s.elevation, s.shadowSize])
    const moved = key !== this.geometryKey
    const refreshShadow = this.lightKey !== lightKey,
      upload = this.changed
    // Face Me objects cast in the sun basis. Orbiting only changes their visible instances.
    if (this.changed) {
      this.triangles = this.batch.update(s.cast && refreshShadow ? sunCam : camera)
      this.changed = false
    }
    if (refreshShadow) {
      if (s.cast) {
        if (this.batch.billboards && !upload) this.batch.update(sunCam, true, true)
        this.drawGeometry(this.light, sunVP, true)
      }
      this.lightKey = lightKey
      this.maskKey = null
    }
    if (((moved && !upload) || (refreshShadow && s.cast)) && this.batch.billboards)
      this.batch.update(camera, true)
    if (moved) {
      this.strokeKey = null
      if (lens) this.drawLens(camera, c, w, h, lens, arc, rawEdges)
      else {
        this.freeAtlas()
        this.drawView(this.g, this.edgeMap, matrix, rawEdges)
      }
      this.haveEdges = rawEdges
      this.geometryKey = key
      this.maskKey = null
      this.bloomKey = null
    }
    if (direct && rawEdges && !this.haveEdges) {
      this.drawEdges(this.g, this.edgeMap, matrix, true)
      this.haveEdges = true
    }
    const hasStrokes = this.batch.strokes.n > 0 && s.lineStyle !== 4
    if (hasStrokes) this.drawStrokes(camera, matrix, lens, arc, s.outerWidth * this.ss)
    const [albedo, normals, ids, emit] = this.g.tex
    const p = new Vector4(sun.x, sun.y, sun.z, 0).applyMatrix4(matrix)
    const u = (this.u = {
      ...s,
      hasStrokes,
      rawEdges,
      ss: this.ss,
      dotSpacing: s.dotSpacing * this.ss,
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
      nearZ: camera.near,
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
    const mk = JSON.stringify([
      s.ao,
      s.contact,
      s.angle,
      s.softness,
      s.objectLines,
      s.materialLines,
      s.lineStyle,
      rawEdges,
    ])
    if (this.maskKey !== mk) {
      this.drawScreen(this.fx, this.masks, u)
      this.maskKey = mk
      this.inkKey = null
    }
    if (s.lineStyle > 0 && s.lineStyle < 4 && s.cleanStrength > 0) {
      const ik = JSON.stringify([s.cleanStrength, s.aa])
      if (ik !== this.inkKey) {
        this.inkMap ??= target(gl, w, h, 1)
        this.drawScreen(this.inkMap, this.clean, u)
        this.inkKey = ik
      }
      u.masks = this.inkMap.tex[0]
    }
    const bk = JSON.stringify([s.bloom, s.glowPower, s.spread, this.ss])
    if (this.bloomKey !== bk) {
      if (s.bloom * s.glowPower > 0) {
        this.drawScreen(this.ping, this.blur, {
          axis: [(s.spread * this.ss) / w, 0],
          blurTex: emit,
          gain: s.glowPower * 4,
        })
        this.drawScreen(this.pong, this.blur, {
          axis: [0, (s.spread * this.ss) / h],
          blurTex: this.ping.tex[0],
          gain: 1,
        })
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
    g.readPixels(
      Math.floor((x + 0.5) * this.ss),
      this.g.h - 1 - Math.floor((y + 0.5) * this.ss),
      1,
      1,
      g.RGBA,
      g.UNSIGNED_BYTE,
      v,
    )
    g.readBuffer(g.COLOR_ATTACHMENT0)
    g.bindFramebuffer(g.FRAMEBUFFER, null)
    return [v[0] + v[1] * 256, v[2] + (v[3] & 127) * 256]
  }
}
