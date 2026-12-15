// 앱 조립부: 컨텍스트, 장면, 카메라, 렌더러, 렌더 타깃, UI를 연결하고 렌더 루프를 돌린다.
// window.__hamjae.getState()는 테스트와 디버깅용 읽기 전용 스냅샷이다. 상태를 바꾸는 API는 노출하지 않는다.
import { createContext, detectCapabilities } from "../rendering/gl.js";
import { createRenderer } from "../rendering/renderer.js";
import { createRenderTargets } from "../rendering/renderTargets.js";
import { createBoxGeometry } from "../scene/box.js";
import { buildTestCity } from "../scene/city.js";
import { createOrbitCamera } from "../camera/orbitCamera.js";
import { unsupportedMessage } from "../loaders/formats.js";
import { createOverlay } from "../ui/overlay.js";

const MAX_DPR = 2;

export function startApp(doc, win) {
  const canvas = doc.getElementById("gl");
  const overlay = createOverlay(doc);

  const state = {
    status: "starting", // starting | running | error | no-webgl2 | context-lost
    error: null,
    fps: 0,
    drawCalls: 0,
    objectCount: 0,
    capabilities: null,
    renderTargets: null,
    lastFile: null
  };

  const camera = createOrbitCamera();

  win.__hamjae = {
    getState() {
      return JSON.parse(JSON.stringify({
        status: state.status,
        error: state.error,
        fps: state.fps,
        drawCalls: state.drawCalls,
        objectCount: state.objectCount,
        capabilities: state.capabilities,
        renderTargets: state.renderTargets,
        camera: camera.snapshot(),
        lastFile: state.lastFile
      }));
    }
  };

  const gl = createContext(canvas);
  if (!gl) {
    state.status = "no-webgl2";
    overlay.message("이 브라우저는 WebGL2를 지원하지 않습니다. 최신 Chrome 또는 Edge에서 열어 주세요.");
    overlay.setStatus("WebGL2 미지원");
    return;
  }

  let renderer = null;
  let renderTargets = null;
  let scene = [];

  try {
    state.capabilities = detectCapabilities(gl);
    const geometry = createBoxGeometry();
    renderer = createRenderer(gl, geometry);
    scene = buildTestCity();
    state.objectCount = scene.length;
    const size = canvasPixelSize();
    renderTargets = createRenderTargets(gl, size.width, size.height);
    state.renderTargets = {
      ok: renderTargets.ok,
      maxDrawBuffers: renderTargets.caps.maxDrawBuffers,
      floatTargets: renderTargets.caps.floatTargets,
      passCount: renderTargets.plan.passCount,
      groups: renderTargets.plan.groups,
      encodings: renderTargets.plan.formats
    };
  } catch (err) {
    state.status = "error";
    state.error = String(err && err.message ? err.message : err);
    overlay.message("초기화 오류: " + state.error);
    overlay.setStatus("오류");
    return;
  }

  overlay.setStatus(state.capabilities.renderer);
  overlay.setStats(
    "오브젝트 " + scene.length + " · 드로우콜 " + scene.length +
    " · 렌더 패스 " + renderTargets.plan.passCount + "개 그룹"
  );

  // ---------- 캔버스 크기 ----------
  function canvasPixelSize() {
    const dpr = Math.min(win.devicePixelRatio || 1, MAX_DPR);
    return {
      width: Math.max(1, Math.floor(canvas.clientWidth * dpr)),
      height: Math.max(1, Math.floor(canvas.clientHeight * dpr))
    };
  }

  function syncSize() {
    const size = canvasPixelSize();
    if (canvas.width !== size.width || canvas.height !== size.height) {
      canvas.width = size.width;
      canvas.height = size.height;
    }
    renderTargets.resize(size.width, size.height);
    return size;
  }

  // ---------- 입력 ----------
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  canvas.addEventListener("pointerdown", (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointerup", () => { dragging = false; });
  canvas.addEventListener("pointercancel", () => { dragging = false; });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    camera.rotate(e.clientX - lastX, e.clientY - lastY);
    lastX = e.clientX;
    lastY = e.clientY;
  });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    camera.zoom(e.deltaY);
  }, { passive: false });

  // ---------- 컨텍스트 손실 ----------
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    state.status = "context-lost";
    overlay.message("그래픽 컨텍스트가 손실되었습니다. 페이지를 새로고침해 주세요. (자동 복구는 아직 미구현)");
  });

  // ---------- 파일 선택 (파싱은 형식별 검증 후 연결) ----------
  const fileInput = doc.getElementById("file");
  fileInput.addEventListener("change", () => {
    const f = fileInput.files && fileInput.files[0];
    if (!f) return;
    state.lastFile = { name: f.name, loaded: false };
    overlay.message(unsupportedMessage(f.name));
    fileInput.value = "";
  });

  // ---------- 렌더 루프 ----------
  let frames = 0;
  let fpsWindowStart = win.performance.now();

  function frame(now) {
    if (state.status === "context-lost") return;
    const size = syncSize();
    state.drawCalls = renderer.draw(scene, camera, size);

    frames++;
    const elapsed = now - fpsWindowStart;
    if (elapsed >= 500) {
      state.fps = Math.round((frames * 1000) / elapsed);
      overlay.setFps(state.fps);
      frames = 0;
      fpsWindowStart = now;
    }
    win.requestAnimationFrame(frame);
  }

  state.status = "running";
  win.requestAnimationFrame(frame);
}
