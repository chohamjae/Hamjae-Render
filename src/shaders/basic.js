// 기본 셰이더 (램버트 조명 + 거리 안개).
// 법선은 CPU에서 계산·캐싱한 역전치 행렬(uNormalMatrix)로 변환한다.
// 고급 셰이더(선화, 카툰, 블룸, SSAO 등)는 이 파일과 같은 인터페이스(in/out, uniform 이름)를 따른다.
// 인터페이스 규약은 ARCHITECTURE.md "셰이더 인터페이스" 참고.

export const BASIC_VERT = `#version 300 es
precision highp float;
in vec3 aPos;
in vec3 aNor;
uniform mat4 uVP;
uniform mat4 uM;
uniform mat3 uNormalMatrix;
out vec3 vN;
out vec3 vW;
void main() {
  vec4 w = uM * vec4(aPos, 1.0);
  vW = w.xyz;
  vN = normalize(uNormalMatrix * aNor);
  gl_Position = uVP * w;
}
`;

export const BASIC_FRAG = `#version 300 es
precision highp float;
in vec3 vN;
in vec3 vW;
uniform vec3 uCol;
uniform vec3 uLightDir;
uniform vec3 uCamPos;
out vec4 outColor;
void main() {
  vec3 n = normalize(vN);
  float diff = max(dot(n, normalize(uLightDir)), 0.0);
  float hemi = 0.5 + 0.5 * n.y;
  vec3 c = uCol * (0.30 * hemi + 0.85 * diff);
  float fog = 1.0 - exp(-length(uCamPos - vW) * 0.010);
  c = mix(c, vec3(0.13, 0.14, 0.17), fog);
  outColor = vec4(c, 1.0);
}
`;
