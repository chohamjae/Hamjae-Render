// 렌더 타깃 계획 (GL 호출 없는 순수 함수, 단위 테스트 가능).
// GPU의 MRT 개수와 부동소수점 렌더 타깃 지원 여부에 따라
// 공통 채널을 한 번에 그릴 그룹(FBO 단위)과 채널별 포맷을 결정한다.
// 지원하지 않으면 같은 정보를 8비트 인코딩으로 담고, 그룹을 나누어 패스를 분리한다.

export const TARGET_CHANNELS = ["albedo", "normal", "depth", "objectId", "materialId"];

export function planRenderTargets({ maxDrawBuffers, floatTargets }) {
  if (!Number.isInteger(maxDrawBuffers) || maxDrawBuffers < 1) {
    throw new RangeError("MAX_DRAW_BUFFERS 값이 올바르지 않습니다: " + maxDrawBuffers);
  }

  const formats = {
    albedo: { internal: "RGBA8", encoding: "srgb-or-linear-8bit" },
    normal: floatTargets
      ? { internal: "RGBA16F", encoding: "float-view-space" }
      : { internal: "RGBA8", encoding: "octahedral-8bit" },
    depth: floatTargets
      ? { internal: "R32F", encoding: "linear-view-depth" }
      : { internal: "RGBA8", encoding: "packed-24bit" },
    objectId: { internal: "RGBA8", encoding: "uint32-little-endian" },
    materialId: { internal: "RGBA8", encoding: "uint32-little-endian" }
  };

  const groups = [];
  for (let i = 0; i < TARGET_CHANNELS.length; i += maxDrawBuffers) {
    groups.push(TARGET_CHANNELS.slice(i, i + maxDrawBuffers));
  }

  return {
    channels: TARGET_CHANNELS,
    formats,
    groups,
    passCount: groups.length,
    singlePass: groups.length === 1,
    fullPrecision: floatTargets
  };
}

// 편집기의 GLSL 출력 순서와 동일하다. 깊이는 색상 첨부 개수에 포함되지 않는다.
export function planStudioTargets({ maxDrawBuffers, maxColorAttachments }) {
  const colors = ["albedo", "normal", "ids", "emission"];
  if (![maxDrawBuffers, maxColorAttachments].every(n => Number.isInteger(n) && n >= colors.length)) {
    throw new RangeError("WebGL2 색상 렌더 타깃 4개를 동시에 사용할 수 없습니다.");
  }
  return { groups: [colors], colorFormat: "RGBA8", depthFormat: "DEPTH_COMPONENT24" };
}
