// 상단/하단 표시와 안내 메시지. 렌더링 로직과 분리해 ChatGPT가 UI를 독립적으로 개선할 수 있도록 한다.
export function createOverlay(doc) {
  const msg = doc.getElementById("msg");
  const fpsEl = doc.getElementById("fps");
  const statEl = doc.getElementById("stat");
  const statusEl = doc.getElementById("status");

  return {
    message(text) {
      msg.textContent = text;
      msg.style.display = "block";
    },
    hideMessage() {
      msg.style.display = "none";
    },
    setFps(fps) {
      fpsEl.textContent = "FPS " + fps;
    },
    setStats(text) {
      statEl.textContent = text;
    },
    setStatus(text) {
      statusEl.textContent = text;
    }
  };
}
