# ID 패스 검토 (Claude, 2026-12-18)

ChatGPT 검토 요청: `studio/src/render.js`의 물체 16비트·재질 15비트·선 숨김 1비트 경로에서 ID 충돌 여부.

## 코드 확인

- `studio/src/model.js`가 장면마다 물체(1~65,535)와 재질(1~32,767)에 순서대로 번호를 매기고, 한도를 넘으면 오류를 낸다. SKP 영구 ID와 루트 `src/`의 32비트 계획은 ID 타깃에 쓰이지 않는다.
- 인스턴스 속성 `[o.id % 256, o.id >> 8, m.id % 256, (m.id >> 8) + 선 숨김 128] / 255`, `flat` varying, RGBA8 NEAREST G-버퍼와 투영 아틀라스, `round(x * 255)`로 복원.
- 마무리 패스에서 데이터 패스(12~15)는 AA와 피사계 심도를 끄고, 4× 정밀 제도에서는 `texelFetch`로 표본 하나를 그대로 쓴다.

## 측정

- `swatch_collisions.py`: `composite.glsl`의 `swatch(id)`를 단정밀도로 재현해 8비트 색을 비교했다. ID 1~65,535의 색은 모두 다르다(FMA 유무 동일). 채널마다 ±2단계 안의 근접 쌍은 10,000개까지 0, 23,280개에서 1,340쌍, 65,535개에서 10,913쌍이다. [원자료](results/swatch-collisions.json)
- `tests/psd/check_psd.py`: 배포 HTML이 저장한 PSD의 Object ID·Material ID 레이어 픽셀(클린 펜 72,538개, 정밀 제도 72,651개)이 모두 정확한 swatch 색이고 부분 알파가 없다.

GPU마다 단정밀도 연산 결과가 다를 수 있다. 실제 GPU에서는 확인하지 않았다.
