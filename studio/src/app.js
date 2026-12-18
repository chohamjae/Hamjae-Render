import { createOrbitCamera } from '../../src/camera/orbitCamera.js'
import { Vector3 } from 'three'
import { Renderer } from './render.js'
import { loadModel } from './model.js'
import { demo, scenes, looks } from './scenes.js'
import { lineStyles, presets, frame, defaultLayers, names, modes } from './style.js'
import { inspector, tabs, guides } from './properties.js'
import { $, nodes, el, icon, button, clamp, option } from './ui.js'
import { download, exportImage, saveProject, project, snapshot, validStyle, validLayers } from './io.js'

const canvas = $('gl'),
  stage = $('stage'),
  notice = $('notice'),
  overlay = $('overlay')
const app = {
  tab: 0,
  selected: 0,
  material: 0,
  lamp: 0,
  reference: null,
  update,
  remember,
  refresh,
  changed,
  view,
  home,
  center,
  camera,
  match,
  clearReference,
  lineArt,
}
let renderError = null
let moving = false,
  settleTimer
let renderer,
  scene,
  state,
  pass = 0,
  selectedLayer = 2,
  history = [],
  future = [],
  lastAction,
  compare = false
let timer,
  queued = false,
  busy = false,
  controller,
  lastFrame = 0,
  fps = 0,
  sceneIndex = 0
const drawProps = inspector(app),
  copy = structuredClone
function toast(text, ms = 3400) {
  clearTimeout(timer)
  notice.hidden = false
  notice.querySelector('span').textContent = text
  $('cancel').hidden = !controller
  if (ms) timer = setTimeout(() => (notice.hidden = true), ms)
}
function error(e) {
  if (e.name === 'AbortError') toast('불러오기를 취소했습니다.')
  else {
    toast(e.message || String(e), 8000)
    $('status').textContent = '오류 · ' + e.message
  }
}
function run(fn) {
  return async (...args) => {
    try {
      await fn(...args)
    } catch (e) {
      error(e)
    }
  }
}
function setState(v) {
  state = app.state = v
}
function newOverlay() {
  return { visible: true, x: 0, y: 0, scale: 1, alpha: 0.54, angle: 0, locked: false }
}
function activate(world, index = -1, projectData) {
  settle(false)
  renderer.setScene(world)
  scene = app.scene = world
  world.demo = index
  sceneIndex = index
  const look = looks[index] || looks[0]
  setState({
    cam: frame(scene),
    look,
    style: copy(presets[look]),
    layers: defaultLayers(),
    overlay: newOverlay(),
    marks: [],
    lights: copy(scene.lights || []),
    ratio: 0,
    guide: 0,
  })
  history = []
  future = []
  lastAction = null
  app.lamp = 0
  app.selected = 0
  app.material = (world.objects[0]?.parts[0]?.mat.id || 1) - 1
  if (projectData) restore(projectData)
  app.tab = 0
  pass = 0
  compare = false
  selectedLayer = 2
  $('find').value = ''
  $('search').value = ''
  $('filename').textContent = scene.name
  $('status').textContent =
    scene.notes.join(' · ') || '오프라인' + (scene.version ? ' · SKP ' + scene.version : '')
  if (scene.notes.length) toast(scene.notes.join('\n'), 8500)
  option($('scenes'), [...scenes.map((n, i) => [n, i]), ...(index < 0 ? [[scene.name, -1]] : [])], index)
  refresh()
  // Build the proxy after the first full frame, before the first gesture if possible.
  if (world.objects.length > 800)
    requestAnimationFrame(() => {
      const prepare = () => {
        if (scene === world && $('motion').value !== 'full' && !renderer.gl.isContextLost())
          renderer.warmPreview()
      }
      if (window.requestIdleCallback) requestIdleCallback(prepare, { timeout: 750 })
      else setTimeout(prepare, 50)
    })
  $('objects').scrollTop = 0
  $('stack').scrollTop = 0
}
function restore(data) {
  setState(data.state)
  scene.objects.forEach((o, i) => {
    const v = data.objects[i]
    o.visible = v.visible
    o.ink = v.ink
    o.cast = v.cast
  })
  scene.materials.forEach((m, i) => {
    const v = data.materials[i]
    for (const k of ['color', 'opacity', 'emission', 'glow', 'rough', 'reflect']) m[k] = v[k]
  })
  renderer.invalidate()
}
function undo(direction) {
  const [prior, other] = direction ? [future, history] : [history, future]
  if (!prior.length) return
  other.push(snapshot(scene, state))
  restore(JSON.parse(prior.pop()))
  lastAction = null
  refresh()
}
function remember(key) {
  if (!state) return
  const now = performance.now()
  if (!key || lastAction?.key !== key || now - lastAction.time > 450) {
    const json = snapshot(scene, state)
    if (json !== history.at(-1)) history.push(json)
    while (history.length > Math.min(40, Math.max(1, Math.floor(8000000 / json.length)))) history.shift()
  }
  future = []
  lastAction = { time: now, key }
  buttons()
}
function buttons() {
  $('undo').disabled = !history.length
  $('redo').disabled = !future.length
  $('compare').classList.toggle('active', compare)
  $('guide').classList.toggle('active', state.guide !== 0)
  $('pass').value = pass
  $('look').value = state.look
  $('pen').value = state.style.lineStyle
}
function view(id) {
  pass = id
  compare = false
  buttons()
  renderLayers()
  update()
}
function lineArt() {
  remember()
  if (state.style.lineStyle === 4) state.style.lineStyle = 1
  state.layers = defaultLayers()
  for (const l of state.layers) l.visible = [2, 3, 16].includes(l.id)
  // White paper under the ink, including on the visible surfaces.
  Object.assign(state.style, {
    paper: true,
    transparent: false,
    monochrome: true,
    ev: 0,
    temperature: 0,
    tone: 0,
    brightness: 0,
    contrast: 1,
    gamma: 1,
  })
  view(0)
  refresh()
  toast('선화 전용 · 실행 취소로 이전 합성을 복원할 수 있습니다.')
}
function home() {
  remember()
  state.cam = frame(scene)
  refresh()
}
function center(obj) {
  remember()
  state.cam.target = obj.center.slice()
  update()
}
function camera(p) {
  remember()
  state.cam = { ...state.cam, ...copy(p) }
  if (p.hiddenLayers) {
    for (const o of scene.objects) if (o.layer) o.visible = !o.hidden && !p.hiddenLayers.includes(o.layer)
    renderer.invalidate()
  }
  refresh()
}
function changed(key, obj) {
  if (key === 'lineStyle') {
    $('pen').value = state.style.lineStyle
    drawProps()
  }
  if (
    obj !== state &&
    obj !== state.cam &&
    obj !== state.style &&
    obj !== state.overlay &&
    !state.lights.includes(obj)
  ) {
    renderer.invalidate()
    if (key === 'visible' || key === 'ink') renderObjects()
  }
  update()
}
function refresh() {
  buttons()
  renderObjects()
  renderLayers()
  nodes('#tabs button').forEach((b, i) => b.classList.toggle('active', i === app.tab && !$('search').value))
  drawProps()
  update()
}
function settle(repaint = true) {
  clearTimeout(settleTimer)
  const redraw = moving
  moving = false
  if (redraw && repaint) update()
}
function navigate(held = false) {
  const mode = $('motion').value
  const heavy = renderer.triangles > 300000 || scene.objects.length > 800 || renderer.batch.groups.size > 500
  if (
    (mode === 'fast' || (mode === 'auto' && heavy)) &&
    !['cylinder', 'five', 'fish'].includes(state.cam.proj)
  ) {
    moving = true
    clearTimeout(settleTimer)
    if (!held) settleTimer = setTimeout(settle, 240)
  }
  update()
}
function update() {
  if (!queued && !busy) {
    queued = true
    requestAnimationFrame(paint)
  }
}
function paint(time) {
  queued = false
  if (busy || !scene) return
  try {
    const sw = stage.clientWidth,
      sh = stage.clientHeight,
      r = state.ratio || sw / sh
    const w = Math.max(1, Math.round(Math.min(sw, sh * r))),
      h = Math.max(1, Math.round(Math.min(sh, sw / r)))
    Object.assign($('frame').style, { width: w + 'px', height: h + 'px' })
    const q = Math.min(+$('quality').value, Math.sqrt(8400000 / (w * h)))
    const width = Math.max(1, Math.round(w * q)),
      height = Math.max(1, Math.round(h * q))
    const preview = moving && renderer.navigate(state, width, height)
    if (!preview) {
      renderer.prepare(state, width, height)
      renderer.show(pass, compare)
    }
    canvas.dataset.motion = preview ? 'fast' : 'full'
    const dt = time - lastFrame
    lastFrame = time
    fps = dt < 700 && dt > 0 ? Math.round(1000 / dt) : 0
    $('stat').textContent =
      (fps ? fps + ' fps  ·  ' : '') +
      (preview ? renderer.previewCount / 3 : renderer.triangles).toLocaleString() +
      ' 삼각형  ·  ' +
      renderer.calls +
      ' 드로우콜'
    const penInfo = state.style.lineStyle === 2 ? (renderer.ss === 2 ? ' · 4× AA' : ' · 클린 펜') : ''
    $('size').textContent = width + ' × ' + height + ' px' + (preview ? '' : penInfo)
    $('badge').textContent =
      (compare ? '기본색  /  보정' : names[pass]) +
      '   ·   ' +
      ({ ortho: '직교', one: '1점', two: '2점', persp: '원근' }[state.cam.proj] || '곡선')
    if (preview) $('badge').textContent = '이동 중 · 경량 미리보기'
    $('badge').hidden = !preview && pass === 0 && !compare
    drawOverlay()
    drawGuides(w, h)
    renderError = null
    canvas.dataset.draw = String(1 + (+canvas.dataset.draw || 0))
  } catch (e) {
    renderError = e.message
    error(e)
  }
}
function drawOverlay() {
  const o = state.overlay
  overlay.hidden = !app.reference || !o.visible
  overlay.classList.toggle('move', !o.locked && app.tab === 5)
  overlay.style.opacity = o.alpha
  overlay.style.transform = `translate(${o.x}%,${o.y}%) rotate(${o.angle}deg) scale(${o.scale})`
}
function drawGuides(w, h) {
  const g = $('guides')
  g.hidden = !state.guide && !compare
  if (g.hidden) return
  g.width = w
  g.height = h
  const ctx = g.getContext('2d')
  function line(x, y, X, Y) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(X, Y)
    ctx.stroke()
  }
  ctx.strokeStyle = '#ffffffda'
  ctx.shadowColor = '#000b'
  ctx.shadowBlur = 2
  if (compare) line(w / 2, 0, w / 2, h)
  if (state.guide === 1) {
    for (let i = 1; i <= 2; i++) {
      line((w * i) / 3, 0, (w * i) / 3, h)
      line(0, (h * i) / 3, w, (h * i) / 3)
    }
    ctx.setLineDash([6, 6])
    ctx.strokeRect(w * 0.05, h * 0.05, w * 0.9, h * 0.9)
  } else if (state.guide === 2) {
    const cam = renderer.camera
    for (const [axis, color] of [
      [[1, 0, 0], '#ffaf9d99'],
      [[0, 1, 0], '#95ffca99'],
      [[0, 0, 1], '#97d4ff99'],
    ]) {
      ctx.strokeStyle = color
      const v = new Vector3(...axis).transformDirection(cam.matrixWorldInverse)
      if (Math.abs(v.z) < 0.00001 || cam.isOrthographicCamera) continue
      v.applyMatrix4(cam.projectionMatrix)
      const x = ((1 + v.x) * w) / 2,
        y = ((1 - v.y) * h) / 2
      for (let i = 0; i < 11; i++) {
        const tx = Math.abs(v.x) > Math.abs(v.y) ? w * 0.5 : (w * i) / 10,
          ty = Math.abs(v.x) > Math.abs(v.y) ? (h * i) / 10 : h * 0.5
        line(x, y, tx * 3 - 2 * x, ty * 3 - 2 * y)
      }
    }
  }
}
function renderObjects() {
  const root = $('objects'),
    filter = $('find').value.toLowerCase()
  const found = scene.objects.filter((o) => (o.name + ' ' + (o.layer || '')).toLowerCase().includes(filter))
  $('count').textContent = scene.objects.length.toLocaleString()
  const frag = document.createDocumentFragment()
  function append(start) {
    for (const o of found.slice(start, start + 250)) {
      const item = el(
        'div',
        'item' + (app.selected === o.id - 1 ? ' selected' : '') + (o.visible ? '' : ' off'),
      )
      item.title = o.name + (o.layer ? ' · ' + o.layer : '')
      const name = icon(el('span', '', o.name), 'cube')
      name.onclick = () => {
        app.selected = o.id - 1
        app.material = (o.parts[0]?.mat.id || 1) - 1
        renderObjects()
        drawProps()
      }
      name.ondblclick = () => center(o)
      const toggle = (k) => {
        remember()
        o[k] = !o[k]
        renderer.invalidate()
        renderObjects()
        drawProps()
        update()
      }
      item.append(
        button('물체 표시 전환', () => toggle('visible'), o.visible ? 'eye' : 'off'),
        name,
      )
      const ink = button('물체 선화 전환', () => toggle('ink'), 'ink')
      if (!o.ink) ink.style.opacity = 0.3
      item.append(ink)
      frag.append(item)
    }
    if (found.length > start + 250) {
      const more = button('더 보기', () => {
        more.remove()
        append(start + 250)
      })
      frag.append(more)
    }
    root.append(frag)
  }
  root.replaceChildren()
  append(0)
}
function renderLayers() {
  const root = $('stack'),
    index = state.layers.findIndex((l) => l.id === selectedLayer),
    active = state.layers[index]
  $('mode').value = active.mode
  $('alpha').value = Math.round(active.opacity * 100)
  $('up').disabled = index === 15
  $('down').disabled = index === 0
  const colors = [
    '',
    '#b4c1cc',
    '#8993a8',
    '#9a879e',
    '#6486bf',
    '#facd80',
    '#ef9e71',
    '#81929f',
    '#c3e4ff',
    '#f37f75',
    '#f6ae76',
    '#95cece',
    '#868c92',
    '#9e9bff',
    '#d9bbff',
    '#81c7bc',
    '#72b2d5',
  ]
  root.replaceChildren(
    ...state.layers
      .slice()
      .reverse()
      .map((l) => {
        const item = el(
          'div',
          'item' + (l.id === selectedLayer ? ' selected' : '') + (l.visible ? '' : ' off'),
        )
        const toggle = button(
          '레이어 표시 전환',
          () => {
            remember()
            l.visible = !l.visible
            view(0)
          },
          l.visible ? 'eye' : 'off',
        )
        const dot = el('span', 'dot')
        dot.style.setProperty('--dot', colors[l.id])
        const label = el('span', '', names[l.id])
        label.onclick = () => {
          selectedLayer = l.id
          renderLayers()
        }
        const solo = button('패스 단독 미리보기', () => view(pass === l.id ? 0 : l.id), 'play')
        if (pass === l.id) solo.classList.add('active')
        item.append(toggle, dot, label, el('small', '', Math.round(l.opacity * 100) + '%'), solo)
        item.draggable = true
        item.ondragstart = (e) => e.dataTransfer.setData('text/x-hjr', l.id)
        item.ondragover = (e) => e.preventDefault()
        item.ondrop = (e) => {
          const id = +e.dataTransfer.getData('text/x-hjr')
          if (id) {
            e.stopPropagation()
            e.preventDefault()
            moveLayer(
              id,
              state.layers.findIndex((x) => x.id === l.id),
            )
          }
        }
        return item
      }),
  )
}
function moveLayer(id, target) {
  const a = state.layers,
    i = a.findIndex((l) => l.id === id)
  if (i < 0 || target < 0 || target >= a.length || i === target) return
  remember()
  selectedLayer = id
  a.splice(target, 0, a.splice(i, 1)[0])
  view(0)
}
function applyLook(name) {
  remember()
  state.look = name
  const { lineStyle, cleanStrength } = state.style
  state.style = { ...copy(presets[name]), lineStyle, cleanStrength }
  state.layers = defaultLayers()
  pass = 0
  compare = false
  refresh()
}
function setTab(i) {
  app.tab = i
  $('search').value = ''
  $('props').scrollTop = 0
  refresh()
}
function selectItem(x, y) {
  if (moving || canvas.dataset.motion === 'fast') {
    settle(false)
    renderer.prepare(state, canvas.width, canvas.height)
    update()
  }
  const rect = canvas.getBoundingClientRect()
  const [obj, mat] = renderer.pick(
    Math.floor(((x - rect.left) * canvas.width) / rect.width),
    Math.floor(((y - rect.top) * canvas.height) / rect.height),
  )
  if (!obj) return
  app.selected = obj - 1
  app.material = mat - 1
  renderObjects()
  drawProps()
  $('objects').querySelector('.selected')?.scrollIntoView({ block: 'nearest' })
  toast(scene.objects[obj - 1].name + ' · ' + scene.materials[mat - 1].name, 1600)
}
function drag(e, move, end) {
  const node = e.currentTarget
  let x = e.clientX,
    y = e.clientY
  node.setPointerCapture(e.pointerId)
  node.onpointermove = (ev) => {
    const dx = ev.clientX - x,
      dy = ev.clientY - y
    x = ev.clientX
    y = ev.clientY
    move(dx, dy, x - e.clientX, y - e.clientY)
  }
  node.onlostpointercapture = () => {
    node.onpointermove = null
    node.onlostpointercapture = null
    end?.(x, y)
  }
}
function orbit(c, distance = c.dist) {
  return createOrbitCamera({
    target: c.target,
    yaw: c.yaw,
    pitch: c.pitch,
    distance,
    pitchMin: -1.52,
    pitchMax: 1.52,
    distanceMin: 0.01,
    distanceMax: scene.radius * 10,
  })
}
canvas.oncontextmenu = (e) => e.preventDefault()
canvas.onauxclick = (e) => {
  if (e.button === 1) e.preventDefault()
}
canvas.onpointerdown = (e) => {
  // Stop Chromium's middle-button autoscroll before it takes the drag.
  if (e.button === 1) e.preventDefault()
  if (busy || !e.isPrimary || e.button > 2) return
  const c = state.cam,
    pan = e.pointerType === 'mouse' ? e.button !== 1 : e.button !== 0 || e.shiftKey
  let moved = false
  drag(
    e,
    (dx, dy, tx, ty) => {
      if (!moved && Math.hypot(tx, ty) < 2) return
      if (!moved) {
        remember()
        moved = true
        dx = tx
        dy = ty
      }
      if (pan) {
        const scale =
          (c.proj === 'ortho' ? c.height : 2 * c.dist * Math.tan((c.fov * Math.PI) / 360)) /
          canvas.clientHeight
        const shift = new Vector3(-dx * scale, dy * scale, 0).applyQuaternion(renderer.camera.quaternion)
        c.target = new Vector3(...c.target).add(shift).toArray()
      } else {
        const control = orbit(c)
        control.rotate(dx, dy)
        c.yaw = control.state.yaw
        c.pitch = control.state.pitch
      }
      navigate(true)
    },
    (x, y) => {
      if (moved && moving) {
        clearTimeout(settleTimer)
        settleTimer = setTimeout(settle, 120)
      }
      if (!moved && e.button === 0 && !e.shiftKey) selectItem(x, y)
    },
  )
}
canvas.onwheel = (e) => {
  e.preventDefault()
  if (busy) return
  const c = state.cam,
    k = c.proj === 'ortho' ? 'height' : 'dist'
  remember('zoom')
  const control = orbit(c, c[k])
  control.zoom(e.deltaY)
  c[k] = control.state.distance
  if (c.proj === 'ortho' && app.tab === 3) drawProps()
  navigate()
}
overlay.onpointerdown = (e) => {
  if (state.overlay.locked) return
  remember()
  drag(
    e,
    (dx, dy) => {
      const o = state.overlay
      o.x = clamp(o.x + (dx * 100) / canvas.clientWidth, -150, 150)
      o.y = clamp(o.y + (dy * 100) / canvas.clientHeight, -150, 150)
      drawOverlay()
    },
    drawProps,
  )
}
for (const side of ['L', 'R']) {
  const elem = side === 'L' ? $('left') : $('right'),
    key = '--' + elem.id
  function width(w) {
    document.documentElement.style.setProperty(key, w + 'px')
    update()
  }
  $('toggle' + side).onclick = () => width(elem.clientWidth > 0 ? 0 : side === 'L' ? 236 : 303)
  $('resize' + side).onpointerdown = (e) =>
    drag(e, (dx) =>
      width(
        clamp(
          elem.clientWidth + (side === 'L' ? dx : -dx),
          side === 'L' ? 180 : 250,
          Math.min(520, innerWidth * 0.45),
        ),
      ),
    )
}
async function readImage(file) {
  if (!file) return
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw Error('원고는 PNG, JPEG, WebP만 읽을 수 있습니다.')
  const url = URL.createObjectURL(file),
    image = new Image()
  image.src = url
  try {
    await image.decode()
    return url
  } catch (e) {
    URL.revokeObjectURL(url)
    throw Error('원고를 해독할 수 없습니다.')
  }
}
function reference(file, url) {
  if (overlay.src) URL.revokeObjectURL(overlay.src)
  if (url) overlay.src = url
  else overlay.removeAttribute('src')
  app.reference = file
}
function match() {
  if (!overlay.naturalHeight) return
  remember()
  state.ratio = overlay.naturalWidth / overlay.naturalHeight
  update()
}
function clearReference() {
  reference(null)
  state.overlay = newOverlay()
  refresh()
}
function validateProject(world, data) {
  const { objects, materials, state: s } = data
  if (objects.length !== world.objects.length || materials.length !== world.materials.length)
    throw Error('프로젝트와 모델의 구성이 다릅니다.')
  s.style = validStyle(s.style)
  validLayers(s.layers)
  if (
    s.lights.length > 8 ||
    !(s.cam.near > 0 && s.cam.far > s.cam.near) ||
    !Array.isArray(s.cam.target) ||
    !Object.hasOwn(presets, s.look)
  )
    throw Error('프로젝트 설정 오류')
  for (const m of materials)
    if (![m.color, m.emission].every((c) => /^#[a-f0-9]{6}$/i.test(c))) throw Error('재질 정보 오류')
}
async function openFiles(files) {
  if (!files.length || busy) return
  const f = files[0]
  controller?.abort()
  const current = (controller = new AbortController())
  const { signal } = current
  const status = (msg) => {
    if (!signal.aborted) toast(msg, 0)
  }
  status('읽는 중 · ' + f.name)
  try {
    if (files.length === 1 && /\.(png|jpe?g|webp)$/i.test(f.name)) {
      const url = await readImage(f)
      signal.throwIfAborted()
      reference(f, url)
      state.overlay = newOverlay()
      setTab(5)
      notice.hidden = true
      return
    }
    if (/\.json$/i.test(f.name)) {
      const preset = JSON.parse(await f.text())
      if (preset.format !== 'hamjae-look-1') throw Error('햄재렌더 프리셋이 아닙니다.')
      const style = validStyle(preset.style),
        layers = validLayers(preset.layers)
      signal.throwIfAborted()
      remember()
      state.style = style
      state.layers = layers
      if (Object.hasOwn(presets, preset.look)) state.look = preset.look
      pass = 0
      refresh()
      toast('프리셋을 불러왔습니다.')
      return
    }
    const pkg = /\.hjr$/i.test(f.name) ? await project(f) : null
    const index = pkg?.demo ?? -1
    if (!Number.isInteger(index) || index < -1 || index >= scenes.length) throw Error('장면 정보 오류')
    const world = index >= 0 ? demo(index) : await loadModel(pkg?.files || files, status, signal)
    if (pkg) validateProject(world, pkg.data)
    const url = await readImage(pkg?.overlay)
    signal.throwIfAborted()
    notice.hidden = true
    reference(pkg?.overlay, url)
    activate(world, index, pkg?.data)
  } finally {
    if (controller === current) {
      controller = null
      $('cancel').hidden = true
    }
  }
}
function fitExport() {
  const w = +$('w').value,
    h = +$('h').value
  if (w >= 16 && h >= 16) {
    remember()
    state.ratio = w / h
    $('output').close()
    refresh()
  }
}
function format() {
  const f = $('format').value
  $('exportPass').disabled = f === 'psd' || f === 'zip'
  $('alphaOutput').disabled = f === 'jpeg'
  $('exportNote').textContent =
    f === 'psd'
      ? '최상단 Beauty를 숨기면 개별 패스를 편집할 수 있습니다. 최대 320만 화소 · 클립스튜디오 호환성 미검증'
      : f === 'jpeg'
        ? '투명한 영역은 흰색으로 채웁니다.'
        : '원고와 가이드는 출력에 포함되지 않습니다. 최대 940만 화소'
}
function showExport() {
  if (busy) return
  const r = state.ratio || canvas.width / canvas.height
  $('sizes').value = ''
  $('w').value = Math.min(8192, Math.round(1920 * Math.min(1, r)))
  $('h').value = Math.min(8192, Math.round(1920 * Math.min(1, 1 / r)))
  $('alphaOutput').checked = state.style.transparent
  $('exportPass').value = pass
  format()
  $('output').showModal()
}
async function output() {
  settle(false)
  const args = {
    width: +$('w').value,
    height: +$('h').value,
    format: $('format').value,
    pass: +$('exportPass').value,
    transparent: $('alphaOutput').checked,
  }
  $('output').close()
  busy = true
  const controls = nodes('aside,header,nav')
  controls.forEach((e) => (e.inert = true))
  const progress = async (name, i) => {
    toast('출력 중 · ' + name + '  ' + i + '/17', 0)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  try {
    await progress('준비', 0)
    await exportImage(renderer, state, args, progress)
    toast(
      state.style.lineStyle === 2 && renderer.ss === 1
        ? '메모리 한도에 맞춰 클린 펜으로 원본 크기를 저장했습니다.'
        : '저장 파일을 만들었습니다.',
    )
  } finally {
    busy = false
    controls.forEach((e) => (e.inert = false))
    update()
  }
}
function info(title, text) {
  $('infoTitle').textContent = title
  $('infoText').textContent = text
  $('info').showModal()
}
function toggleUI() {
  document.body.classList.toggle('clean')
  update()
}
async function full() {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
function guide() {
  state.guide = (state.guide + 1) % guides.length
  toast(guides[state.guide], 1500)
  refresh()
}
function split() {
  pass = 0
  compare = !compare
  refresh()
}
function saveLook() {
  const v = JSON.stringify(
    { format: 'hamjae-look-1', style: state.style, look: state.look, layers: state.layers },
    null,
    2,
  )
  download(new Blob([v], { type: 'application/json' }), state.look + '.json')
}
function bind() {
  nodes('[data-icon]').forEach((e) => icon(e, e.dataset.icon))
  document.addEventListener('click', (e) =>
    nodes('.menu').forEach((m) =>
      m.classList.toggle('open', e.target === m.firstElementChild && !m.classList.contains('open')),
    ),
  )
  const clicks = {
    render: output,
    export: showExport,
    renderMenu: showExport,
    preview: fitExport,
    closeExport: () => $('output').close(),
    closeInfo: () => $('info').close(),
    open: () => $('modelInput').click(),
    add: () => $('modelInput').click(),
    quickOpen: () => $('modelInput').click(),
    loadLook: () => $('lookInput').click(),
    loadProject: () => $('projectInput').click(),
    loadOverlay: () => $('imageInput').click(),
    saveLook,
    savePreset: saveLook,
    saveProject: () => saveProject(scene, state, app.reference),
    home,
    resetCam: home,
    reset: () => applyLook(state.look),
    undo: () => undo(false),
    redo: () => undo(true),
    guide,
    compare: split,
    full,
    expand: full,
    hide: toggleUI,
    restore: toggleUI,
    cancel: () => controller?.abort(),
    resetLayers: () => {
      remember()
      state.layers = defaultLayers()
      state.style.paper = false
      view(0)
    },
    up: () => moveLayer(selectedLayer, state.layers.findIndex((l) => l.id === selectedLayer) + 1),
    down: () => moveLayer(selectedLayer, state.layers.findIndex((l) => l.id === selectedLayer) - 1),
    license: () => info('오픈소스 고지', $('licenses').content.textContent),
    shortcuts: () =>
      info(
        '조작 방법',
        `왼쪽 드래그      카메라 평행 이동 (오른쪽 드래그도 가능)
휠 누르고 드래그   중심을 기준으로 회전
휠 굴리기          확대 / 축소
왼쪽 클릭          면과 재질 선택
W A S D           앞 / 왼쪽 / 뒤 / 오른쪽
Q E                  아래 / 위
Home              구도 초기화
G / B               가이드 / 보정 전후 비교
Tab / F            UI 숨기기 / 전체 화면
Ctrl O / S         모델 열기 / 프로젝트 저장
Ctrl Z               실행 취소
Ctrl Shift Z       다시 실행
Ctrl Enter         내보내기

SKP, GLB, GLTF, OBJ, FBX를 화면에 놓아 열 수 있습니다.
외부 텍스처와 BIN, MTL은 모델과 함께 선택하세요.
원고는 원고 탭에서 드래그하며, 잠그면 3D를 조작합니다.
모델을 교체하기 전에 프로젝트를 파일로 저장하세요.`,
      ),
  }
  for (const [id, fn] of Object.entries(clicks)) $(id).onclick = run(fn)
  for (const id of ['modelInput', 'imageInput', 'lookInput', 'projectInput'])
    $(id).onchange = run((e) => {
      const files = [...e.target.files]
      e.target.value = ''
      return openFiles(files)
    })
  document.ondragover = (e) => e.preventDefault()
  document.ondrop = run((e) => {
    e.preventDefault()
    return openFiles([...e.dataTransfer.files])
  })
  $('sizes').onchange = (e) => {
    if (e.target.value) [$('w').value, $('h').value] = e.target.value.split('x')
  }
  $('w').oninput = $('h').oninput = () => ($('sizes').value = '')
  $('format').onchange = format
  option(
    $('look'),
    Object.keys(presets).map((k) => [k, k]),
  )
  option(
    $('quality'),
    [
      ['초저사양 · 40%', 0.4],
      ['저사양 · 65%', 0.65],
      ['균형 · 100%', 1],
      ['고품질 · 150%', 1.5],
      ['최고 · 200%', 2],
    ],
    1,
  )
  option($('pen'), lineStyles)
  $('pen').onchange = () => {
    const selectedPen = +$('pen').value
    remember()
    state.style.lineStyle = selectedPen
    changed('lineStyle', state.style)
  }
  $('motion').onchange = () => settle()
  $('quality').onchange = update
  option($('pass'), names)
  option($('exportPass'), names)
  option($('mode'), modes)
  $('pass').onchange = (e) => view(+e.target.value)
  $('look').onchange = (e) => applyLook(e.target.value)
  $('scenes').onchange = (e) => {
    controller?.abort()
    reference(null)
    notice.hidden = true
    activate(demo(+e.target.value), +e.target.value)
  }
  $('mode').onchange = (e) => {
    remember()
    state.layers.find((l) => l.id === selectedLayer).mode = +e.target.value
    view(0)
  }
  $('alpha').oninput = (e) => {
    if (!e.target.value) return
    remember('alpha')
    state.layers.find((l) => l.id === selectedLayer).opacity = clamp(+e.target.value / 100, 0, 1)
    pass = 0
    buttons()
    update()
  }
  $('alpha').onchange = renderLayers
  $('find').oninput = renderObjects
  $('search').oninput = () => {
    drawProps()
    $('props').scrollTop = 0
  }
  tabs.forEach(([name, type], i) => {
    const b = button(name, () => setTab(i))
    b.id = 'tab' + i
    icon(b, type)
    $('tabs').append(b)
  })
  document.onkeydown = run((e) => {
    if (busy || document.querySelector('dialog[open]')) return
    const k = e.code
    if (k === 'Escape') {
      nodes('.menu').forEach((m) => m.classList.remove('open'))
      notice.hidden = true
      return
    }
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) && k !== 'Escape') return
    const command = e.ctrlKey || e.metaKey
    const fn = command
      ? {
          KeyO: clicks.open,
          KeyS: clicks.saveProject,
          Enter: showExport,
          KeyZ: () => undo(e.shiftKey),
          KeyY: clicks.redo,
        }[k]
      : { Tab: toggleUI, KeyF: full, KeyG: guide, KeyB: split, Home: home, Slash: clicks.shortcuts }[k]
    if (fn) {
      e.preventDefault()
      if (!e.repeat) return fn()
      return
    }
    const v = {
      KeyA: [-1, 0, 0],
      KeyD: [1, 0, 0],
      KeyW: [0, 0, -1],
      KeyS: [0, 0, 1],
      KeyQ: [0, -1, 0],
      KeyE: [0, 1, 0],
    }[k]
    if (!command && v) {
      e.preventDefault()
      remember('move')
      const delta = new Vector3(...v).multiplyScalar(state.cam.dist * (e.shiftKey ? 0.16 : 0.033))
      if (v[1] === 0) delta.applyQuaternion(renderer.camera.quaternion)
      state.cam.target = new Vector3(...state.cam.target).add(delta).toArray()
      navigate()
    }
  })
  new ResizeObserver(update).observe(stage)
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    toast('그래픽 연결이 끊겼습니다. 복구 중입니다.', 0)
  })
  canvas.addEventListener(
    'webglcontextrestored',
    run(() => {
      renderer = new Renderer(canvas)
      renderer.setScene(scene)
      refresh()
      toast('그래픽 연결 복구 완료')
    }),
  )
}
try {
  bind()
  renderer = new Renderer(canvas)
  activate(demo(0), 0)
} catch (e) {
  renderError = e.message
  error(e)
  toast('렌더러 초기화 실패\n' + e.message, 0)
}

// Keep the engine's diagnostics API, without exposing writable renderer state.
window.__hamjae = Object.freeze({
  getState() {
    const ready = !!canvas.dataset.draw && !renderer?.gl.isContextLost()
    return copy({
      status: renderError ? 'error' : ready ? 'running' : 'starting',
      error: renderError,
      scene: scene?.name,
      objectCount: scene?.objects.length ?? 0,
      camera: state && orbit(state.cam).snapshot(),
      capabilities: renderer?.capabilities,
      renderTargets: { ok: ready && !!renderer?.g && !renderError, groups: renderer?.plan.groups },
      drawCalls: renderer?.calls ?? 0,
      lineStyle: state?.style.lineStyle,
      samples: renderer?.ss ** 2,
      preview: canvas.dataset.motion === 'fast',
      triangles: canvas.dataset.motion === 'fast' ? renderer.previewCount / 3 : renderer?.triangles,
      fps,
    })
  },
})
