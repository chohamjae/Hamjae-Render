// 확장형 렌더 타깃 (FBO + MRT). 수명 규칙은 ARCHITECTURE.md "렌더 타깃 수명" 참고.
// 캔버스 크기가 바뀔 때만 재할당하며, dispose()로 GPU 자원을 해제한다.
import { planRenderTargets } from "./renderTargetPlan.js";

const GL_FORMATS = {
  RGBA8: { internal: "RGBA8", format: "RGBA", type: "UNSIGNED_BYTE" },
  RGBA16F: { internal: "RGBA16F", format: "RGBA", type: "HALF_FLOAT" },
  R32F: { internal: "R32F", format: "RED", type: "FLOAT" }
};

export function createRenderTargets(gl, width, height) {
  const caps = {
    maxDrawBuffers: gl.getParameter(gl.MAX_DRAW_BUFFERS),
    floatTargets: !!gl.getExtension("EXT_color_buffer_float")
  };
  const plan = planRenderTargets(caps);

  let size = { width: 0, height: 0 };
  let passes = []; // { fbo, textures: {channel: texture}, group, status }
  let ok = false;

  function releaseGroup(pass) {
    for (const tex of Object.values(pass.textures)) gl.deleteTexture(tex);
    gl.deleteFramebuffer(pass.fbo);
  }

  function allocate(w, h) {
    for (const pass of passes) releaseGroup(pass);
    passes = [];
    ok = true;

    for (const group of plan.groups) {
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      const textures = {};
      const drawBuffers = [];

      group.forEach((channel, i) => {
        const spec = GL_FORMATS[plan.formats[channel].internal];
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl[spec.internal], w, h, 0, gl[spec.format], gl[spec.type], null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const attachment = gl.COLOR_ATTACHMENT0 + i;
        gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, gl.TEXTURE_2D, tex, 0);
        textures[channel] = tex;
        drawBuffers.push(attachment);
      });

      gl.drawBuffers(drawBuffers);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      const complete = status === gl.FRAMEBUFFER_COMPLETE;
      if (!complete) ok = false;
      passes.push({ fbo, textures, group, complete, status });
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    size = { width: w, height: h };
  }

  allocate(width, height);

  return {
    plan,
    caps,
    get size() {
      return { ...size };
    },
    get ok() {
      return ok;
    },
    get passes() {
      return passes.map((p) => ({ group: [...p.group], complete: p.complete }));
    },
    resize(w, h) {
      if (w === size.width && h === size.height) return;
      allocate(w, h);
    },
    dispose() {
      for (const pass of passes) releaseGroup(pass);
      passes = [];
      ok = false;
    }
  };
}
