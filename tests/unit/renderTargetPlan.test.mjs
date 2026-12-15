import { test } from "node:test";
import assert from "node:assert/strict";
import { planRenderTargets, TARGET_CHANNELS } from "../../src/rendering/renderTargetPlan.js";

test("MRT 8개와 float 지원: 한 번의 패스로 5개 채널을 모두 쓴다", () => {
  const plan = planRenderTargets({ maxDrawBuffers: 8, floatTargets: true });
  assert.equal(plan.singlePass, true);
  assert.equal(plan.passCount, 1);
  assert.deepEqual(plan.groups[0], TARGET_CHANNELS);
  assert.equal(plan.formats.normal.internal, "RGBA16F");
  assert.equal(plan.formats.depth.internal, "R32F");
  assert.equal(plan.fullPrecision, true);
});

test("MRT 4개: 5개 채널을 4개와 1개 그룹으로 나눠 패스를 분리한다", () => {
  const plan = planRenderTargets({ maxDrawBuffers: 4, floatTargets: true });
  assert.equal(plan.passCount, 2);
  assert.deepEqual(plan.groups, [
    ["albedo", "normal", "depth", "objectId"],
    ["materialId"]
  ]);
});

test("float 미지원: 법선은 옥타헤드럴 8비트, 깊이는 24비트 패킹으로 대체한다", () => {
  const plan = planRenderTargets({ maxDrawBuffers: 8, floatTargets: false });
  assert.equal(plan.fullPrecision, false);
  assert.equal(plan.formats.normal.internal, "RGBA8");
  assert.equal(plan.formats.normal.encoding, "octahedral-8bit");
  assert.equal(plan.formats.depth.internal, "RGBA8");
  assert.equal(plan.formats.depth.encoding, "packed-24bit");
});

test("MAX_DRAW_BUFFERS가 잘못되면 예외를 던진다", () => {
  assert.throws(() => planRenderTargets({ maxDrawBuffers: 0, floatTargets: true }), RangeError);
  assert.throws(() => planRenderTargets({ maxDrawBuffers: 2.5, floatTargets: true }), RangeError);
});
