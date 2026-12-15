// 파일 형식 감지. 실제 로더는 형식별 검증이 끝난 뒤 연결한다.
// status: "planned"(구현 예정, 아직 검증 전) | "unknown"
// 검증되지 않은 형식은 "지원한다"고 표시하지 않는다.
const FORMATS = {
  skp: { label: "SketchUp (SKP)", status: "planned" },
  glb: { label: "GLB", status: "planned" },
  gltf: { label: "glTF", status: "planned" },
  obj: { label: "OBJ", status: "planned" },
  fbx: { label: "FBX", status: "planned" }
};

export function detectFormat(fileName) {
  const dot = String(fileName).lastIndexOf(".");
  const ext = dot >= 0 ? String(fileName).slice(dot + 1).toLowerCase() : "";
  const info = FORMATS[ext];
  return {
    ext,
    label: info ? info.label : ext.toUpperCase() || "확장자 없음",
    status: info ? info.status : "unknown"
  };
}

export function unsupportedMessage(fileName) {
  const f = detectFormat(fileName);
  if (f.status === "planned") {
    return "'" + fileName + "' (" + f.label + ") 파일은 아직 읽을 수 없습니다.\n" +
      "해당 형식의 로더는 검증 후 연결될 예정입니다.";
  }
  return "'" + fileName + "' 파일 형식은 지원하지 않습니다.";
}
