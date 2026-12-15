// WebGL2 컨텍스트 생성, 셰이더 컴파일, 기능 감지.

export function createContext(canvas, attributes = {}) {
  return canvas.getContext("webgl2", Object.assign({ antialias: true, alpha: false }, attributes)) || null;
}

export function detectCapabilities(gl) {
  const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  return {
    webgl2: true,
    renderer: dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : "GPU 정보 비공개",
    maxDrawBuffers: gl.getParameter(gl.MAX_DRAW_BUFFERS),
    maxColorAttachments: gl.getParameter(gl.MAX_COLOR_ATTACHMENTS),
    maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    floatTargets: !!gl.getExtension("EXT_color_buffer_float")
  };
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || "(로그 없음)";
    gl.deleteShader(shader);
    throw new Error("셰이더 컴파일 오류: " + log);
  }
  return shader;
}

export function compileProgram(gl, vertSource, fragSource) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSource);
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) || "(로그 없음)";
    gl.deleteProgram(program);
    throw new Error("프로그램 링크 오류: " + log);
  }
  return program;
}
