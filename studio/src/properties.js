import { $, button, option, el, controls } from './ui.js'
import { lineStyles, inkWidth } from './style.js'
import { lamp } from './scenes.js'
export const tabs = [
  ['조명', 'sun'],
  ['선화', 'ink'],
  ['색감', 'tone'],
  ['카메라', 'camera'],
  ['재질', 'cube'],
  ['원고', 'image'],
]
export const guides = ['가이드 끄기', '삼등분 · 안전 영역', '소실점 · 투시선']
export function inspector(app) {
  const { update, remember, refresh, changed } = app
  const { group, row, note, start } = controls($('props'), changed, remember)
  function list(title, items, index, choose) {
    const e = option(el('select'), items, index)
    e.setAttribute('aria-label', title)
    e.onchange = () => choose(+e.value)
    row(e)
  }
  return function draw() {
    const { state, scene, tab } = app,
      { style: s, cam: c, lights, overlay: o } = state
    start(tab, $('search').value)
    group(0, '태양광', s, (a) => {
      a('방향 °', 'azimuth', -180, 180, 1)
      a('높이 °', 'elevation', 1, 89, 1)
      a('빛 색상', 'sunColor')
      a('강도', 'power', 0, 3)
      a('주변광', 'ambient', 0, 1.8)
      a('주변광 색상', 'ambientColor')
      a('간접 반사', 'bounce', 0, 1)
    })
    group(0, '그림자', s, (a) => {
      a('태양 그림자', 'cast')
      a('그림자 색상', 'tint')
      a('어둡기', 'darkness', 0, 1)
      a('부드러움', 'softness', 0, 4, 0.1)
      a(
        '해상도',
        'shadowSize',
        [512, 1024, 2048, 4096].map((x) => [x + ' px', x]),
      )
      a('접촉 그림자', 'contact', 0, 2)
      a('환경광 차폐', 'ao', 0, 3)
    })
    group(0, '하늘과 안개', s, (a) => {
      a('하늘 색상', 'sky')
      a('수평선·배경', 'horizon')
      a('배경 단색', 'solid')
      a('투명 배경', 'transparent')
      a('안개 색상', 'fogColor')
      a('시작 거리', 'fogStart', 0, Math.max(scene.radius, 50), 0.1)
      a('거리 밀도', 'haze', 0, 0.2, 0.001)
      a('높이 밀도', 'mist', 0, 0.2, 0.001)
    })
    group(0, '발광과 빛 번짐', s, (a) => {
      a('발광 배율', 'glowPower', 0, 4)
      a('블룸', 'bloom', 0, 2)
      a('퍼짐 반경', 'spread', 1, 12, 0.1)
      a('렌즈 플레어', 'flare', 0, 2)
      note('재질 탭에서 발광할 표면을 선택하세요. 플레어는 태양이 화면에 보일 때 표시됩니다.')
    })
    function addLight(spot) {
      remember()
      const [x, y, z] = c.target
      lights.push({ ...lamp(x, y + 2, z, '#ffe1b6', 2, Math.max(4, c.dist)), spot })
      app.lamp = lights.length - 1
      refresh()
    }
    if (app.lamp >= lights.length) app.lamp = 0
    const l = lights[app.lamp]
    group(0, '개별 광원 · ' + lights.length + '/8', l, (a) => {
      if (lights.length < 8)
        row(
          button('＋ 포인트', () => addLight(false)),
          button('＋ 스포트', () => addLight(true)),
        )
      if (!l) return
      list(
        '광원 선택',
        lights.map((l, i) => (l.spot ? '스포트 ' : '포인트 ') + (i + 1)),
        app.lamp,
        (i) => {
          app.lamp = i
          draw()
        },
      )
      a('빛 색상', 'color')
      a('강도', 'power', 0, 10)
      a('반경', 'range', 0.1, Math.max(50, c.dist * 2), 0.1)
      for (const k of ['x', 'y', 'z']) {
        const center = scene.center['xyz'.indexOf(k)],
          r = scene.radius * 2
        a(k.toUpperCase() + ' 위치', k, center - r, center + r, 0.01)
      }
      if (l.spot) {
        a('방향 °', 'azimuth', -180, 180, 1)
        a('높이 °', 'elevation', -90, 90, 1)
        a('반각 °', 'cone', 4, 89, 1)
      }
      row(
        button('광원 삭제', () => {
          remember()
          lights.splice(app.lamp, 1)
          refresh()
        }),
      )
    })
    group(1, '선 스타일', s, (a) => {
      a('스타일', 'lineStyle', lineStyles)
      if ([1, 2, 3].includes(s.lineStyle)) a('잔선 정리', 'cleanStrength', 0, 1)
      note(
        [
          '기존 선화의 거친 질감과 세부선을 유지합니다.',
          '끊어진 점과 겹친 선을 줄이고 창틀과 지붕선을 정리합니다.',
          '픽셀당 4개 표본으로 대각선을 매끄럽게 그립니다. 해상도 한도를 넘으면 클린 펜을 사용합니다.',
          '외곽선과 물체 경계만 표시합니다. 내부선과 원본 선은 숨깁니다.',
          '외곽선과 내부선을 숨깁니다. 설정한 굵기와 색은 유지됩니다.',
        ][s.lineStyle],
      )
    })
    if (s.lineStyle === 4 && tab === 1 && !$('search').value) return
    group(1, '외곽선', s, (a) => {
      a('선 색상', 'ink')
      a('두께 px', 'outerWidth', inkWidth.min, inkWidth.max, inkWidth.step)
      a('불투명도', 'outerAlpha', 0, 1)
      a('물체 경계', 'objectLines')
      note('외곽선과 내부선은 최소 1px입니다. 거리에 따라 굵기가 변하지 않습니다. 선을 숨기려면 불투명도를 0으로 설정하세요.')
    })
    if (s.lineStyle < 3)
      group(1, '내부선', s, (a) => {
        a('선 색상', 'fineInk')
        a('두께 px', 'innerWidth', inkWidth.min, inkWidth.max, inkWidth.step)
        a('불투명도', 'innerAlpha', 0, 1)
        a('최소 면각 °', 'angle', 1, 150, 1)
        a('재질 경계', 'materialLines')
        if (scene.version) a('SKP 원본 선', 'rawEdges')
        a('경계 부드럽게', 'aa')
        row(
          button('외곽선 보기', () => app.view(2)),
          button('내부선 보기', () => app.view(3)),
          button('합성', () => app.view(0)),
        )
        row(button('흰 종이에 선화만', () => app.lineArt()))
      })
    const obj = scene.objects[app.selected]
    if (obj)
      group(1, '선택 물체', obj, (a) => {
        note(obj.name)
        a('선 표시', 'ink')
        a('그림자 생성', 'cast')
      })
    group(2, '색상 보정', s, (a) => {
      a('노출 EV', 'ev', -3, 3)
      a('밝기', 'brightness', -0.5, 0.5)
      a('대비', 'contrast', 0, 2)
      a('채도', 'saturation', 0, 2)
      a('감마', 'gamma', 0.25, 2.5)
      a('색온도', 'temperature', -1, 1)
    })
    group(2, '만화 표현', s, (a) => {
      a('명암 단계', 'steps', [['연속', 0], ...[2, 3, 4, 5, 6, 7, 8].map((x) => [x + '단계', x])])
      a('흑백', 'monochrome')
      a('스크린톤', 'tone', 0, 1)
      a('망점 간격 px', 'dotSpacing', 3, 18, 0.5)
      a('경계 부드럽게', 'aa')
    })
    group(3, '투영과 렌즈', c, (a) => {
      a(
        '투영',
        'proj',
        [
          ['자유 원근 · 3점', 'persp'],
          ['1점 투시', 'one'],
          ['2점 투시', 'two'],
          ['직교 투영', 'ortho'],
          ['4점 · 원통 파노라마', 'cylinder'],
          ['5점 · 반구 투시', 'five'],
          ['어안 · 등입체각', 'fish'],
        ],
        null,
        null,
        refresh,
      )
      if (c.proj === 'cylinder') a('수평 화각 °', 'panorama', 120, 360, 1)
      else if (c.proj === 'five') note('반구 180° · 중심에서 가장자리까지 각도에 비례해 투영합니다.')
      else if (c.proj === 'fish') a('대각 화각 °', 'fishAngle', 90, 240, 1)
      else if (c.proj === 'ortho') a('시야 높이', 'height', 0.001, scene.radius * 6, 0.01)
      else {
        c.mm = 12 / Math.tan((c.fov * Math.PI) / 360)
        a('수직 시야각 °', 'fov', 10, 130, 0.1, () => {
          sync('mm', 12 / Math.tan((c.fov * Math.PI) / 360))
          update()
        })
        a('초점거리 mm', 'mm', 5.6, 137, 0.1, () => {
          c.fov = (Math.atan(12 / c.mm) * 360) / Math.PI
          sync('fov', c.fov)
          update()
        })
      }
      a('기울기 °', 'roll', -180, 180, 0.1)
      a('앞 자르기', 'near', 0.001, Math.max(c.dist * 1.5, scene.radius), 0.001, () => {
        c.far = Math.max(c.near + 0.01, c.far)
        sync('far', c.far)
        update()
      })
      a('먼 자르기', 'far', 0.1, Math.max(scene.radius * 15, 500), 0.1, () => {
        c.near = Math.min(c.near, c.far - 0.01)
        sync('near', c.near)
        update()
      })
    })
    group(3, '피사계 심도', c, (a) => {
      a('초점 거리', 'focus', 0.01, Math.max(c.dist * 3, 20), 0.01)
      a('흐림 반경 px', 'aperture', 0, 18, 0.1)
      row(
        button('현재 중심에 초점', () => {
          remember()
          c.focus = c.dist
          refresh()
        }),
      )
    })
    group(3, '구도와 가이드', state, (a) => {
      a('가이드', 'guide', guides)
      a('출력 비율', 'ratio', [
        ['화면 채우기', 0],
        ['가로 16:9', 16 / 9],
        ['가로 4:3', 4 / 3],
        ['정사각 1:1', 1],
        ['세로 9:16', 9 / 16],
        ['웹툰 1:3', 1 / 3],
        ...(state.ratio ? [['현재 비율', state.ratio]] : []),
      ])
      row(
        button('구도 저장', () => {
          remember()
          state.marks.push({ ...structuredClone(c), name: '구도 ' + (state.marks.length + 1) })
          draw()
        }),
        button('처음 구도', app.home),
      )
      const pages = scene.pages.concat(state.marks)
      if (pages.length)
        list('저장 구도', [['저장된 구도 선택', -1], ...pages.map((p, i) => [p.name, i])], -1, (i) => {
          if (i >= 0) app.camera(pages[i])
        })
      note('렌즈 환산은 센서 높이 24 mm 기준입니다. WASD 이동 · Q/E 하강/상승 · Shift 가속')
    })
    const mat = scene.materials[app.material]
    if (mat)
      group(4, '표면 재질', mat, (a) => {
        list(
          '재질 선택',
          scene.materials.map((m) => m.name),
          app.material,
          (i) => {
            app.material = i
            draw()
          },
        )
        a('기본 색상', 'color')
        a('거칠기', 'rough', 0.03, 1)
        a('반사도', 'reflect', 0, 1)
        a('불투명도', 'opacity', 0, 1)
        a('발광 색상', 'emission')
        a('발광 강도', 'glow', 0, 4)
        note('뷰포트에서 면을 클릭해 재질을 선택하세요. 같은 재질을 공유하는 모든 물체에 적용됩니다.')
      })
    if (obj)
      group(4, '선택 물체', obj, (a) => {
        note(obj.name + (obj.layer ? ' · ' + obj.layer : ''))
        a('표시', 'visible')
        a('선 표시', 'ink')
        a('그림자 생성', 'cast')
        row(button('선택 물체 중심으로', () => app.center(obj)))
        if (obj.properties && Object.keys(obj.properties).length)
          note(Object.keys(obj.properties).length + '개 동적 속성 · 수식 미실행')
      })
    group(5, '원고 오버레이', o, (a) => {
      row(button('원고 이미지 열기', () => $('imageInput').click()))
      note(
        '클립스튜디오에서 PNG, JPEG 또는 WebP로 저장한 이미지를 불러옵니다. 원고는 출력에 포함되지 않습니다.',
      )
      if (!app.reference) return
      a('원고 표시', 'visible')
      a('잠금', 'locked', null, null, null, refresh)
      a('불투명도', 'alpha', 0, 1)
      if (!o.locked) {
        a('가로 위치 %', 'x', -150, 150, 0.1)
        a('세로 위치 %', 'y', -150, 150, 0.1)
        a('배율', 'scale', 0.05, 5)
        a('회전 °', 'angle', -180, 180, 0.1)
        row(
          button('가운데 정렬', () => {
            remember()
            Object.assign(o, { x: 0, y: 0, scale: 1, angle: 0 })
            refresh()
          }),
        )
      }
      row(button('원고 비율 맞춤', app.match), button('제거', app.clearReference))
    })
    if (!$('props').childElementCount) $('props').append(el('p', 'pad', '일치하는 설정이 없습니다.'))
  }
}
function sync(key, value) {
  for (const e of document.querySelectorAll('[data-key="' + key + '"] input')) {
    e.value = +value.toFixed(3)
    e.style.setProperty('--at', (100 * (+e.value - e.min)) / (e.max - e.min) + '%')
  }
}
