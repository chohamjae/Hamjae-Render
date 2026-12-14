// 기본 렌더러 (Beauty 패스 한 장). 고급 패스는 ChatGPT 담당 모듈에서 같은 인터페이스로 추가한다.
import { compileProgram } from "./gl.js";
import { BASIC_FRAG, BASIC_VERT } from "../shaders/basic.js";
import { multiply, perspective } from "../math/mat4.js";

export function createRenderer(gl, geometry) {
  const program = compileProgram(gl, BASIC_VERT, BASIC_FRAG);

  const loc = {
    aPos: gl.getAttribLocation(program, "aPos"),
    aNor: gl.getAttribLocation(program, "aNor"),
    uVP: gl.getUniformLocation(program, "uVP"),
    uM: gl.getUniformLocation(program, "uM"),
    uNormalMatrix: gl.getUniformLocation(program, "uNormalMatrix"),
    uCol: gl.getUniformLocation(program, "uCol"),
    uLightDir: gl.getUniformLocation(program, "uLightDir"),
    uCamPos: gl.getUniformLocation(program, "uCamPos")
  };

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, geometry.positions, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(loc.aPos);
  gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);

  const norBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, norBuf);
  gl.bufferData(gl.ARRAY_BUFFER, geometry.normals, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(loc.aNor);
  gl.vertexAttribPointer(loc.aNor, 3, gl.FLOAT, false, 0, 0);

  const idxBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geometry.indices, gl.STATIC_DRAW);

  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.BACK);

  const lightDir = [0.55, 0.8, 0.35];

  // nodes: createNode()로 만든 노드 배열, camera: createOrbitCamera()의 결과
  function draw(nodes, camera, viewport) {
    gl.viewport(0, 0, viewport.width, viewport.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const view = camera.viewMatrix();
    const proj = perspective(0.6, viewport.width / viewport.height, 0.5, 400);
    const vp = multiply(proj, view);
    const eye = camera.eye();

    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.uniformMatrix4fv(loc.uVP, false, vp);
    gl.uniform3fv(loc.uLightDir, lightDir);
    gl.uniform3fv(loc.uCamPos, eye);

    let drawCalls = 0;
    for (const node of nodes) {
      // 거울 반전 노드는 삼각형 감김 방향이 뒤집히므로 앞면 기준을 바꾼다.
      gl.frontFace(node.mirrored ? gl.CW : gl.CCW);
      gl.uniformMatrix4fv(loc.uM, false, node.world);
      gl.uniformMatrix3fv(loc.uNormalMatrix, false, node.normalMatrix);
      gl.uniform3fv(loc.uCol, node.color);
      gl.drawElements(gl.TRIANGLES, geometry.indices.length, gl.UNSIGNED_SHORT, 0);
      drawCalls++;
    }
    gl.frontFace(gl.CCW);
    gl.bindVertexArray(null);
    return drawCalls;
  }

  function dispose() {
    gl.deleteProgram(program);
    gl.deleteVertexArray(vao);
    gl.deleteBuffer(posBuf);
    gl.deleteBuffer(norBuf);
    gl.deleteBuffer(idxBuf);
  }

  return { draw, dispose, program };
}
