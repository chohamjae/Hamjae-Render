import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createOrbitCamera } from "../../src/camera/orbitCamera.js";
import { planStudioTargets } from "../../src/rendering/renderTargetPlan.js";
import { detectFormat } from "../../src/loaders/formats.js";

test("편집기의 작은 장면 및 올려다보는 구도를 기본 오비트로 제어한다", () => {
  const cam = createOrbitCamera({ distance: 1, pitchMin: -1.52, pitchMax: 1.52, distanceMin: 0.01, distanceMax: 30 });
  cam.rotate(0, -1000);
  cam.zoom(-1e6);
  assert.equal(cam.state.pitch, -1.52);
  assert.equal(cam.state.distance, 0.01);
  cam.zoom(1e6);
  assert.equal(cam.state.distance, 30);
});

test("편집기 MRT 계획은 실제 GLSL 출력 슬롯과 일치한다", () => {
  const plan = planStudioTargets({ maxDrawBuffers: 4, maxColorAttachments: 4 });
  const shader = readFileSync(new URL("../../studio/src/shaders/mesh.frag.glsl", import.meta.url), "utf8");
  const slots = [...shader.matchAll(/layout\(location=(\d+)\) out vec4 (\w+);/g)];
  assert.equal(slots.length, 4);
  assert.deepEqual(plan.groups[0], slots.sort((a, b) => a[1] - b[1]).map(m => m[2]));
  assert.equal(plan.depthFormat, "DEPTH_COMPONENT24");
  assert.throws(() => planStudioTargets({ maxDrawBuffers: 4, maxColorAttachments: 3 }), RangeError);
  assert.throws(() => planStudioTargets({ maxDrawBuffers: 3, maxColorAttachments: 4 }), RangeError);
});

test("보조 파일은 모델로 선택하지 않고 대문자 확장자를 처리한다", () => {
  for (const ext of ["SKP", "GLB", "GLTF", "OBJ", "FBX"]) {
    const f = detectFormat("a.b." + ext);
    assert.equal(f.status, "partial");
    assert.equal(f.ext, ext.toLowerCase());
  }
  for (const name of ["file", "image.png", "a.mtl", "a.constructor", "a.__proto__"])
    assert.equal(detectFormat(name).status, "unknown");
});
