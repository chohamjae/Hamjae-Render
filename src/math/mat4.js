// 열 우선(column-major) 4x4 행렬 유틸리티.
// 법선 행렬은 모델 행렬 상단 3x3의 역전치이며, 셰이더에 mat3로 전달한다.

export function identity() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

export function multiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  }
  return o;
}

export function translation(x, y, z) {
  const m = identity();
  m[12] = x;
  m[13] = y;
  m[14] = z;
  return m;
}

export function scaling(x, y, z) {
  const m = identity();
  m[0] = x;
  m[5] = y;
  m[10] = z;
  return m;
}

// Y축 기준 오른손 좌표계 회전.
export function rotationY(angle) {
  const m = identity();
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  m[0] = c;
  m[2] = -s;
  m[8] = s;
  m[10] = c;
  return m;
}

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function normalize(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

export function perspective(fovy, aspect, near, far) {
  const t = 1 / Math.tan(fovy / 2);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = t / aspect;
  m[5] = t;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

export function lookAt(eye, target, up) {
  const z = normalize(sub(eye, target));
  const x = normalize(cross(up, z));
  const y = cross(z, x);
  const m = identity();
  m[0] = x[0];
  m[4] = x[1];
  m[8] = x[2];
  m[1] = y[0];
  m[5] = y[1];
  m[9] = y[2];
  m[2] = z[0];
  m[6] = z[1];
  m[10] = z[2];
  m[12] = -dot(x, eye);
  m[13] = -dot(y, eye);
  m[14] = -dot(z, eye);
  return m;
}

// 모델 행렬 상단 3x3의 행렬식.
export function determinant3(m) {
  const a = m[0], b = m[1], c = m[2];
  const d = m[4], e = m[5], f = m[6];
  const g = m[8], h = m[9], i = m[10];
  return a * (e * i - h * f) - d * (b * i - h * c) + g * (b * f - e * c);
}

// 법선 행렬 = (M3x3)^-T = 여인자 행렬 / det.
// 회전, 비균등 스케일, 중첩 변환, 거울 반전(det < 0)을 모두 처리한다.
// 반환: 열 우선 Float32Array(9), GLSL mat3 uniform에 그대로 전달 가능.
// 특이 행렬(det ≈ 0)은 법선을 정의할 수 없으므로 예외를 던진다.
export function normalMatrixFromModel(m) {
  const a = m[0], b = m[1], c = m[2];
  const d = m[4], e = m[5], f = m[6];
  const g = m[8], h = m[9], i = m[10];

  // 행 우선 M = [[a d g],[b e h],[c f i]]
  const det = a * (e * i - h * f) - d * (b * i - h * c) + g * (b * f - e * c);
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) {
    throw new RangeError("특이 행렬(det ≈ 0): 법선 행렬을 계산할 수 없습니다.");
  }

  // 여인자 C[r][c]
  const C = [
    [e * i - h * f, h * c - b * i, b * f - e * c],
    [g * f - d * i, a * i - g * c, d * c - a * f],
    [d * h - g * e, g * b - a * h, a * e - d * b]
  ];

  const out = new Float32Array(9);
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 3; col++) {
      out[col * 3 + r] = C[r][col] / det;
    }
  }
  return out;
}

// 법선 행렬을 벡터에 적용 (테스트 및 CPU 측 검증용).
export function transformNormal(n3, v) {
  return [
    n3[0] * v[0] + n3[3] * v[1] + n3[6] * v[2],
    n3[1] * v[0] + n3[4] * v[1] + n3[7] * v[2],
    n3[2] * v[0] + n3[5] * v[1] + n3[8] * v[2]
  ];
}

// 점 변환 (테스트 및 CPU 측 검증용).
export function transformPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]
  ];
}
