import { test } from "node:test";
import assert from "node:assert/strict";
import { createOrbitCamera } from "../../src/camera/orbitCamera.js";
import { buildTestCity } from "../../src/scene/city.js";

test("드래그 회전: yaw는 -dx*0.005, pitch는 +dy*0.005만큼 바뀐다", () => {
  const cam = createOrbitCamera({ yaw: 0, pitch: 0.5 });
  cam.rotate(120, 40);
  assert.ok(Math.abs(cam.state.yaw - (-0.6)) < 1e-9);
  assert.ok(Math.abs(cam.state.pitch - 0.7) < 1e-9);
});

test("pitch는 0.05~1.5 범위로 제한된다", () => {
  const cam = createOrbitCamera({ pitch: 0.5 });
  cam.rotate(0, 10000);
  assert.equal(cam.state.pitch, 1.5);
  cam.rotate(0, -10000);
  assert.equal(cam.state.pitch, 0.05);
});

test("휠 줌은 거리를 4~120 범위로 제한한다", () => {
  const cam = createOrbitCamera({ distance: 32 });
  cam.zoom(-1e6);
  assert.equal(cam.state.distance, 4);
  cam.zoom(1e6);
  assert.equal(cam.state.distance, 120);
});

test("눈 위치는 대상으로부터 거리와 같다", () => {
  const cam = createOrbitCamera({ yaw: 1.1, pitch: 0.3, distance: 20, target: [1, 2, 3] });
  const e = cam.eye();
  const d = Math.hypot(e[0] - 1, e[1] - 2, e[2] - 3);
  assert.ok(Math.abs(d - 20) < 1e-9);
});

test("테스트 도시 장면은 같은 시드에서 항상 같은 구성이 된다", () => {
  const a = buildTestCity(42);
  const b = buildTestCity(42);
  assert.equal(a.length, b.length);
  assert.ok(a.length > 50);
  assert.ok(a.some((n) => n.mirrored), "거울 반전 구성 요소가 있어야 한다");
  assert.ok(a.some((n) => n.parent), "중첩 구성 요소가 있어야 한다");
  for (let i = 0; i < a.length; i++) {
    assert.equal(a[i].name, b[i].name);
    for (const v of a[i].normalMatrix) assert.ok(Number.isFinite(v));
  }
});
