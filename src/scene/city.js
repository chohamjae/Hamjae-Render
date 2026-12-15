// 테스트용 도시 블록 장면. 시드가 같으면 항상 같은 배치가 나온다.
// 중첩 구성 요소(옥상 장식), 회전 구성 요소, 거울 반전 구성 요소를 포함해
// 변환 경로가 실제로 검증되도록 구성했다.
import { createNode } from "./node.js";
import { createRandom } from "../math/random.js";

export function buildTestCity(seed = 20261214) {
  const rnd = createRandom(seed);
  const nodes = [];

  nodes.push(createNode({
    name: "ground",
    position: [0, -0.1, 0],
    scale: [60, 0.2, 60],
    color: [0.3, 0.31, 0.33]
  }));

  for (let gi = -7; gi <= 6; gi++) {
    for (let gj = -7; gj <= 6; gj++) {
      if (rnd() < 0.18) continue;
      const h = 1.5 + Math.pow(rnd(), 2) * 9;
      const w = 1.4 + rnd() * 0.8;
      const x = gi * 2.2 + (rnd() - 0.5) * 0.4;
      const z = gj * 2.2 + (rnd() - 0.5) * 0.4;
      const tone = 0.45 + rnd() * 0.35;
      const angle = (rnd() - 0.5) * 0.3;

      const building = createNode({
        name: `block_${gi}_${gj}`,
        position: [x, h / 2, z],
        rotationYAngle: angle,
        scale: [w, h, w],
        color: [tone * 0.9, tone * 0.95, tone * 1.05]
      });
      nodes.push(building);

      // 옥상 장식: 부모 변환을 상속하는 중첩 구성 요소
      if (rnd() < 0.3) {
        nodes.push(createNode({
          name: `rooftop_${gi}_${gj}`,
          parent: building,
          position: [0, 0.6, 0],
          scale: [0.5, 0.2, 0.5],
          color: [0.7, 0.6, 0.4]
        }));
      }
    }
  }

  // 거울 반전 구성 요소 (det < 0): 면 방향(컬링) 처리를 검증하기 위한 예
  nodes.push(createNode({
    name: "mirrored_sign",
    position: [-4, 0.75, -4],
    scale: [-1.2, 1.5, 0.4],
    color: [0.8, 0.2, 0.2]
  }));

  return nodes;
}
