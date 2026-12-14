export const $ = (id) => document.getElementById(id)
export const nodes = (selector) => [...document.querySelectorAll(selector)]
export function el(tag, cls = '', text = '') {
  const e = document.createElement(tag)
  e.className = cls
  e.textContent = text
  return e
}
export function option(select, items, value) {
  select.replaceChildren(...items.map((item, i) => new Option(...(Array.isArray(item) ? item : [item, i]))))
  if (value !== undefined) select.value = value
  return select
}
const icons = {
  left: 'M3 4H21V20H3ZM9 4V20M5.5 8H6M5.5 11H6',
  right: 'M3 4H21V20H3ZM15 4V20M18 8H18.5M18 11H18.5',
  expand: 'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
  focus: 'M3 9V4H8M16 4H21V9M21 15V20H16M8 20H3V15M16 12A4 4 0 1 0 8 12A4 4 0 1 0 16 12Z',
  export: 'M12 3V15M7 10L12 15L17 10M4 15V20H20V15',
  save: 'M4 3H16L21 8V21H4ZM8 3V10H16V3M8 21V14H17V21',
  folder: 'M2 7V5H9L12 8H21V18H3ZM3 18L6 11H22L20 18',
  undo: 'M4 11L9 6M4 11L9 16M4 11H14Q21 11 21 19',
  redo: 'M20 11L15 6M20 11L15 16M20 11H10Q3 11 3 19',
  reset: 'M4 10A8 8 0 1 1 6 18M4 4V10H10',
  down: 'M6 9L12 15L18 9',
  up: 'M6 15L12 9L18 15',
  close: 'M6 6L18 18M6 18L18 6',
  cube: 'M12 2L21 7V17L12 22L3 17V7ZM3 7L12 12L21 7M12 12V22',
  layers: 'M2 7L12 2L22 7L12 12ZM2 12L12 17L22 12M2 17L12 22L22 17',
  sliders: 'M3 6H7M12 6H21M3 18H12M17 18H21M3 12H14M19 12H21M7 4H12V8H7ZM14 10H19V14H14ZM12 16H17V20H12Z',
  search: 'M16 10A6.5 6.5 0 1 1 3 10A6.5 6.5 0 1 1 16 10ZM15 15L21 21',
  split: 'M3 5H21V19H3ZM12 2V22M5 9L8 7M5 14L10 9M7 17L10 14',
  grid: 'M3 3H21V21H3ZM9 3V21M15 3V21M3 9H21M3 15H21',
  mouse: 'M6 9A6 6 0 0 1 18 9V15A6 6 0 0 1 6 15ZM12 6V10',
  eye: 'M2 12Q12 -2 22 12Q12 26 2 12ZM15 12A3 3 0 1 0 9 12A3 3 0 1 0 15 12Z',
  off: 'M3 3L21 21M9 6Q16 4 22 12L19 16M15 18Q8 20 2 12L5 8',
  sun: 'M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12ZM12 2V4M12 20V22M2 12H4M20 12H22M5 5L6.5 6.5M17.5 17.5L19 19M5 19L6.5 17.5M17.5 6.5L19 5',
  ink: 'M3 21L6 14L17 3L21 7L10 18ZM6 14L10 18M14 6L18 10M14 21H21',
  tone: 'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12ZM12 3V21M16 6V18M19 9V15',
  camera: 'M2 7H7L9 4H15L17 7H22V20H2ZM16 13A4 4 0 1 1 8 13A4 4 0 1 1 16 13Z',
  image: 'M3 4H21V20H3ZM3 17L9 11L14 16L17 13L21 17M15 8H16V9H15Z',
  play: 'M7 5L19 12L7 19Z',
}
export function icon(e, type) {
  e.dataset.icon = type
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.65')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('stroke-linecap', 'round')
  const p = document.createElementNS(svg.namespaceURI, 'path')
  p.setAttribute('d', icons[type])
  svg.append(p)
  e.prepend(svg)
  if (e.title) e.setAttribute('aria-label', e.title)
  return e
}
export function button(title, fn, type) {
  const e = el('button', '', type ? '' : title)
  e.title = title
  e.onclick = fn
  return type ? icon(e, type) : e
}
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export function controls(root, onChange, remember) {
  let parent, section, query, tab, all
  const folded = new Set()
  function group(panel, name, obj, fn) {
    if (!query && panel !== tab) return
    parent = el('details')
    parent.open = !!query || !folded.has(name)
    parent.ontoggle = () => {
      if (!query) parent.open ? folded.delete(name) : folded.add(name)
    }
    parent.append(el('summary', '', name))
    section = name
    fn((...args) => add(obj, ...args))
    if (parent.childElementCount > 1) root.append(parent)
  }
  function row(...items) {
    const e = el('div', 'row')
    e.append(...items)
    parent.append(e)
    return e
  }
  function add(obj, label, key, min, max, step = 0.01, change = onChange) {
    if (query && !(section + ' ' + label).toLowerCase().includes(query)) return
    const title = el('span', '', label),
      w = row(title)
    w.title = section + ' · ' + label
    w.dataset.key = key
    function input(type) {
      const e = el('input')
      e.type = type
      e.setAttribute('aria-label', label)
      w.append(e)
      e.onfocus = () => {
        e.dataset.initial = JSON.stringify(obj[key])
      }
      return e
    }
    const set = (v) => {
      if (obj[key] === v) return
      remember(key)
      obj[key] = v
      change(key, obj)
    }
    if (Array.isArray(min)) {
      const e = option(el('select'), min, obj[key])
      e.setAttribute('aria-label', label)
      w.append(e)
      e.onchange = () => set(typeof obj[key] === 'number' ? Number(e.value) : e.value)
    } else if (typeof obj[key] === 'boolean') {
      const e = input('checkbox')
      e.checked = obj[key]
      e.onchange = () => set(e.checked)
    } else if (typeof obj[key] === 'string') {
      const code = el('small', '', obj[key].toUpperCase())
      w.append(code)
      const e = input('color')
      e.value = obj[key]
      e.oninput = () => {
        code.textContent = e.value.toUpperCase()
        set(e.value)
      }
    } else {
      const a = input('range'),
        b = input('number')
      for (const e of [a, b]) {
        e.min = min
        e.max = max
        e.step = step
      }
      const sync = () => {
        a.value = obj[key]
        b.value = +obj[key].toFixed(4)
        a.style.setProperty('--at', clamp((100 * (obj[key] - min)) / (max - min), 0, 100) + '%')
      }
      a.oninput = () => {
        set(+a.value)
        sync()
      }
      b.oninput = () => {
        if (b.value && Number.isFinite(+b.value) && +b.value >= min && +b.value <= max) {
          set(+b.value)
          a.value = b.value
          a.style.setProperty('--at', (100 * (obj[key] - min)) / (max - min) + '%')
        }
      }
      b.onchange = () => {
        if (b.value) set(clamp(+b.value, min, max))
        sync()
      }
      b.onkeydown = (e) => {
        if (e.key === 'Enter') b.blur()
      }
      sync()
    }
  }
  function start(current, text) {
    root.replaceChildren()
    tab = current
    query = text.trim().toLowerCase()
  }
  function note(text) {
    if (!query) parent.append(el('p', '', text))
  }
  return { group, row, note, start }
}
