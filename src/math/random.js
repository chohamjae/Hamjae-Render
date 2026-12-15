// 결정적 난수 생성기 (LCG). 같은 시드는 항상 같은 장면을 만든다.
export function createRandom(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
