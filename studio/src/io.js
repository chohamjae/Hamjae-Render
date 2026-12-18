import { writePsd } from 'ag-psd'
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate'
import { passNames, names, psdModes, base, defaultLayers, inkWidth } from './style.js'

export function download(blob, name) {
  const url = URL.createObjectURL(blob),
    link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export const asBlob = (canvas, type = 'png') =>
  new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('이미지 저장 실패'))), 'image/' + type, 0.96),
  )
function copy(canvas, white = false) {
  const out = document.createElement('canvas')
  out.width = canvas.width
  out.height = canvas.height
  const g = out.getContext('2d')
  if (white) {
    g.fillStyle = 'white'
    g.fillRect(0, 0, out.width, out.height)
  }
  g.drawImage(canvas, 0, 0)
  return out
}
export async function exportImage(renderer, state, { width, height, format, pass, transparent }, progress) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    Math.min(width, height) < 16 ||
    Math.max(width, height) > 8192
  )
    throw Error('가로와 세로는 16~8192 사이 정수로 입력하세요.')
  if (format === 'psd' && width * height > 3200000)
    throw Error('PSD는 메모리 보호를 위해 320만 화소 이하로 저장하세요.')
  const name = renderer.scene.name.replace(/[\\/:*?"<>|]/g, '_')
  const style = { ...state.style, transparent: transparent && format !== 'jpeg' }
  renderer.prepare({ ...state, style }, width, height)
  const canvas = renderer.canvas
  if (format === 'png' || format === 'jpeg') {
    renderer.show(pass)
    download(
      await asBlob(format === 'jpeg' ? copy(canvas, true) : canvas, format),
      name + '_' + passNames[pass] + '.' + format,
    )
    return
  }
  if (format === 'zip') {
    const archive = {}
    for (let id = 0; id < 17; id++) {
      await progress(passNames[id], id + 1)
      renderer.show(id)
      archive[String(id).padStart(2, '0') + '_' + passNames[id] + '.png'] = new Uint8Array(
        await (await asBlob(canvas)).arrayBuffer(),
      )
    }
    download(new Blob([zipSync(archive, { level: 0 })], { type: 'application/zip' }), name + '_passes.zip')
    return
  }
  renderer.show(0)
  const flat = copy(canvas),
    children = []
  for (const layer of state.layers) {
    await progress(passNames[layer.id], children.length + 1)
    renderer.show(layer.id)
    children.push({
      name: passNames[layer.id] + ' · ' + names[layer.id],
      canvas: copy(canvas),
      hidden: !layer.visible || (layer.id === 16 && transparent),
      opacity: layer.opacity,
      blendMode: psdModes[layer.mode],
    })
  }
  // Preserve the actual graded raster and the editable stack separately.
  children.push({ name: 'Beauty · 보정 결과 (숨기면 개별 패스)', canvas: flat })
  const psd = writePsd({ width, height, canvas: flat, children }, { noBackground: true })
  download(new Blob([psd], { type: 'image/vnd.adobe.photoshop' }), name + '.psd')
}
export function snapshot(scene, state) {
  return JSON.stringify({
    state,
    objects: scene.objects.map(({ visible, ink, cast }) => ({ visible, ink, cast })),
    materials: scene.materials.map(({ color, opacity, emission, glow, rough, reflect }) => ({
      color,
      opacity,
      emission,
      glow,
      rough,
      reflect,
    })),
  })
}
export async function saveProject(scene, state, overlay) {
  const files = scene.files || [],
    manifest = {
      version: 1,
      demo: scene.demo,
      files: files.map((f) => f.name),
      overlay: overlay?.type,
      data: JSON.parse(snapshot(scene, state)),
    }
  const archive = { 'project.json': strToU8(JSON.stringify(manifest)) }
  for (const [i, file] of files.entries()) archive['assets/' + i] = new Uint8Array(await file.arrayBuffer())
  if (overlay) archive.overlay = new Uint8Array(await overlay.arrayBuffer())
  download(new Blob([zipSync(archive, { level: 1 })], { type: 'application/zip' }), 'Hamjae-Render.hjr')
}
export async function project(file) {
  let total = 0
  const archive = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(e) {
      if ((total += e.originalSize) > 512 * 1024 * 1024) throw Error('압축 해제 크기 초과')
      return /^(project\.json|assets\/\d+|overlay)$/.test(e.name)
    },
  })
  const m = JSON.parse(strFromU8(archive['project.json']))
  if (m.version !== 1 || !Array.isArray(m.files)) throw Error('프로젝트 형식 오류')
  return {
    ...m,
    files: m.files.map((n, i) => new File([archive['assets/' + i]], n)),
    overlay: archive.overlay ? new File([archive.overlay], 'reference', { type: m.overlay }) : null,
  }
}
export function validStyle(style) {
  const result = {}
  if (!style) throw Error('프리셋 형식 오류')
  for (const [k, value] of Object.entries(base)) {
    // Older .hjr projects and looks keep their original pen.
    const v = style[k] ?? (k === 'lineStyle' ? 0 : value)
    if (
      typeof v !== typeof value ||
      (typeof v === 'number' && (!Number.isFinite(v) || Math.abs(v) > 1e7)) ||
      (typeof v === 'string' && !/^#[0-9a-f]{6}$/i.test(v))
    )
      throw Error('설정 오류 · ' + k)
    result[k] = v
  }
  // Legacy projects sometimes used a zero width to switch off just one pen.
  for (const pen of ['outer', 'inner']) {
    const width = result[pen + 'Width']
    if (width <= 0) result[pen + 'Alpha'] = 0
    result[pen + 'Width'] = Math.max(inkWidth.min, Math.min(inkWidth.max, width))
  }
  if (![0, 1, 2, 3, 4].includes(result.lineStyle) || result.cleanStrength < 0 || result.cleanStrength > 1)
    throw Error('선 스타일 정보 오류')
  if (![512, 1024, 2048, 4096].includes(result.shadowSize) || result.gamma <= 0 || result.dotSpacing < 1)
    throw Error('지원하지 않는 프리셋입니다.')
  return result
}
export function validLayers(layers) {
  if (
    !Array.isArray(layers) ||
    layers.length !== 16 ||
    new Set(layers.map((l) => l.id)).size !== 16 ||
    layers.some(
      (l) =>
        !Number.isInteger(l.id) ||
        l.id < 1 ||
        l.id > 16 ||
        !Number.isInteger(l.mode) ||
        l.mode < 0 ||
        l.mode > 8 ||
        typeof l.visible !== 'boolean' ||
        !Number.isFinite(l.opacity) ||
        l.opacity < 0 ||
        l.opacity > 1,
    )
  )
    throw Error('레이어 형식 오류')
  return layers
}
