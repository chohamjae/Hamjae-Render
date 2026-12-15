// 통합 편집기의 파일 감지. 부분 지원 형식의 구체적인 범위는 COMPATIBILITY.md 참조.
const FORMATS = {
  skp: { label: "SketchUp (SKP)", status: "partial" },
  glb: { label: "GLB", status: "partial" },
  gltf: { label: "glTF", status: "partial" },
  obj: { label: "OBJ", status: "partial" },
  fbx: { label: "FBX", status: "partial" }
};

export function detectFormat(fileName) {
  const dot = String(fileName).lastIndexOf(".");
  const ext = dot >= 0 ? String(fileName).slice(dot + 1).toLowerCase() : "";
  const info = Object.hasOwn(FORMATS, ext) ? FORMATS[ext] : null;
  return {
    ext,
    label: info ? info.label : ext.toUpperCase() || "확장자 없음",
    status: info ? info.status : "unknown"
  };
}

export function unsupportedMessage(fileName) {
  const f = detectFormat(fileName);
  if (f.status === "partial") {
    return "'" + fileName + "' (" + f.label + ") 파일은 골격 테스트 화면에서 열 수 없습니다. 통합 편집기를 사용하세요.";
  }
  return "'" + fileName + "' 파일 형식은 지원하지 않습니다.";
}
