import { test } from "node:test";
import assert from "node:assert/strict";
import {
  determinant3,
  identity,
  lookAt,
  multiply,
  normalMatrixFromModel,
  rotationY,
  scaling,
  transformNormal,
  transformPoint,
  translation
} from "../../src/math/mat4.js";
import { createNode } from "../../src/scene/node.js";
import { createRandom } from "../../src/math/random.js";

const EPS = 1e-5;

function near(a, b, eps = EPS) {
  assert.ok(Math.abs(a - b) <= eps, `기대값 ${b}, 실제값 ${a}`);
}

// 독립적인 역행렬 계산 (가우스-조던). 법선 행렬 검증의 기준값으로 쓴다.
function inverse3(m) {
  // 행 우선 3x3 행렬 A[r][c] = m[c*4+r]
  const A = [0, 1, 2].map((r) => [0, 1, 2].map((c) => m[c * 4 + r]));
  const I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const M = A.map((row, r) => [...row, ...I[r]]);
  for (let col = 0; col < 3; col++) {
    let piv = col;
    for (let r = col + 1; r < 3; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    [M[col], M[piv]] = [M[piv], M[col]];
    const p = M[col][col];
    for (let c = 0; c < 6; c++) M[col][c] /= p;
    for (let r = 0; r < 3; r++) {
      if (r === col) continue;
      const f = M[r][col];
      for (let c = 0; c < 6; c++) M[r][c] -= f * M[col][c];
    }
  }
  return M.map((row) => row.slice(3));
}

// 기준 법선 행렬: (M^-1)^T, 열 우선 9개 값으로 반환
function referenceNormalMatrix(m) {
  const inv = inverse3(m);
  const out = new Float32Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out[c * 3 + r] = inv[c][r];
  return out;
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

test("단위 행렬과 곱셈", () => {
  const T = translation(1, 2, 3);
  const I = identity();
  const P = multiply(I, T);
  for (let i = 0; i < 16; i++) near(P[i], T[i]);
});

test("비균등 스케일: 법선 (1,1,0)은 (0.5,1,0) 방향이 된다", () => {
  const N = normalMatrixFromModel(scaling(2, 1, 1));
  const n = transformNormal(N, [1, 1, 0]);
  near(n[0], 0.5);
  near(n[1], 1);
  near(n[2], 0);
});

test("비균등 스케일에서 법선은 변환된 접선에 수직을 유지한다", () => {
  const M = scaling(2, 1, 0.5);
  const N = normalMatrixFromModel(M);
  const n = [1, 1, 0];
  const t = [1, -1, 0]; // n과 수직인 접선
  near(dot(n, t), 0);
  // 접선은 M으로 변환(평행 이동 없는 벡터), 법선은 역전치로 변환
  near(dot(transformNormal(N, n), transformPoint(M, t)), 0);
});

test("회전이 포함된 변환에서 역전치 행렬이 기준값과 일치한다", () => {
  const rnd = createRandom(7);
  for (let k = 0; k < 200; k++) {
    const M = multiply(
      translation(rnd() * 10 - 5, rnd() * 10 - 5, rnd() * 10 - 5),
      multiply(rotationY(rnd() * 6.28), scaling(0.2 + rnd() * 3, 0.2 + rnd() * 3, 0.2 + rnd() * 3))
    );
    const got = normalMatrixFromModel(M);
    const ref = referenceNormalMatrix(M);
    for (let i = 0; i < 9; i++) near(got[i], ref[i], 1e-4);
  }
});

test("거울 반전(det < 0)에서도 법선이 접선에 수직이고 det 부호를 올바르게 보고한다", () => {
  const M = scaling(-1.2, 1.5, 0.4);
  assert.ok(determinant3(M) < 0);
  const node = createNode({ scale: [-1.2, 1.5, 0.4] });
  assert.equal(node.mirrored, true);

  const N = normalMatrixFromModel(M);
  const ref = referenceNormalMatrix(M);
  for (let i = 0; i < 9; i++) near(N[i], ref[i], 1e-5);
});

test("중첩 구성 요소: 자식 월드 행렬 = 부모 월드 * 자식 로컬", () => {
  const parent = createNode({ position: [1, 2, 3], rotationYAngle: 0.4, scale: [2, 3, 1] });
  const child = createNode({ parent, position: [0, 0.5, 0], scale: [0.5, 0.2, 0.5] });
  const expected = multiply(parent.world, child.local);
  for (let i = 0; i < 16; i++) near(child.world[i], expected[i]);

  const ref = referenceNormalMatrix(child.world);
  for (let i = 0; i < 9; i++) near(child.normalMatrix[i], ref[i], 1e-4);
});

test("특이 행렬은 예외를 던진다 (법선 정의 불가)", () => {
  assert.throws(() => normalMatrixFromModel(scaling(0, 1, 1)), RangeError);
  assert.throws(() => createNode({ scale: [1, 0, 1] }), RangeError);
});

test("lookAt은 눈 위치를 원점으로 보낸다", () => {
  const eye = [3, 4, 5];
  const V = lookAt(eye, [0, 0, 0], [0, 1, 0]);
  const p = transformPoint(V, eye);
  near(p[0], 0);
  near(p[1], 0);
  near(p[2], 0);
});
