#!/usr/bin/env node
// 단일 HTML 빌드 스크립트 (외부 의존성 없음).
// src/ 아래의 ES 모듈을 따라가며 하나의 IIFE 번들로 묶고, src/index.html 템플릿에 인라인한다.
// 지원 문법: 이름 있는 import/export (`import { a as b } from "./x.js"`, `export function|const|let|var|class`, `export { a as b }`).
// 기본 내보내기, 네임스페이스 import, 순환 의존성은 지원하지 않으며 감지되면 빌드를 실패시킨다.
// 결과물에 외부 URL, 외부 스크립트, 링크 태그가 있으면 빌드를 실패시킨다.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
const ENTRY = join(SRC, "main.js");
const TEMPLATE = join(SRC, "index.html");
const OUT_DIR = join(ROOT, "dist", "skeleton");
const OUT_FILE = join(OUT_DIR, "index.html");

const IMPORT_RE = /^import\s*\{([^}]*)\}\s*from\s*["'](\.{1,2}\/[^"']+)["'];?[ \t]*$/gm;
const EXPORT_DECL_RE = /^export\s+(function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm;
const EXPORT_LIST_RE = /^export\s*\{([^}]*)\};?[ \t]*$/gm;

function fail(message) {
  throw new Error("[build] " + message);
}

function moduleId(absPath) {
  return relative(SRC, absPath).split(sep).join(posix.sep);
}

function parseNamedList(text) {
  return text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/);
      if (!m) fail("지원하지 않는 이름 구문: " + part);
      return { from: m[1], to: m[2] || m[1] };
    });
}

function transformModule(absPath, source, depsOut) {
  const id = moduleId(absPath);
  const dir = dirname(absPath);
  const requires = [];
  const exportsMap = []; // { exported, local }

  let code = source.replace(IMPORT_RE, (_, names, spec) => {
    const target = resolve(dir, spec);
    const depId = moduleId(target.endsWith(".js") ? target : target + ".js");
    depsOut.push(target.endsWith(".js") ? target : target + ".js");
    const bindings = parseNamedList(names)
      .map((b) => (b.from === b.to ? b.to : b.from + ": " + b.to))
      .join(", ");
    requires.push('const { ' + bindings + ' } = __require(' + JSON.stringify(depId) + ');');
    return "";
  });

  code = code.replace(EXPORT_LIST_RE, (_, names) => {
    for (const b of parseNamedList(names)) exportsMap.push({ exported: b.to, local: b.from });
    return "";
  });

  code = code.replace(EXPORT_DECL_RE, (_, kind, name) => {
    exportsMap.push({ exported: name, local: name });
    return kind + " " + name;
  });

  if (/^export\s/m.test(code)) fail(id + ": 지원하지 않는 export 구문이 있습니다.");
  if (/^import\s/m.test(code)) fail(id + ": 지원하지 않는 import 구문이 있습니다.");
  if (/\bimport\.meta\b/.test(code)) fail(id + ": import.meta는 번들에서 사용할 수 없습니다.");

  const assigns = exportsMap.map((e) => "__exports[" + JSON.stringify(e.exported) + "] = " + e.local + ";");

  return [
    '__defs[' + JSON.stringify(id) + '] = function (__exports, __require) {',
    '"use strict";',
    requires.join("\n"),
    code,
    assigns.join("\n"),
    "};"
  ].join("\n");
}

function collectModules() {
  const order = [];
  const seen = new Set();
  const bodies = new Map();

  function visit(absPath) {
    if (seen.has(absPath)) return;
    seen.add(absPath);
    let source;
    try {
      source = readFileSync(absPath, "utf8");
    } catch {
      fail("모듈을 찾을 수 없습니다: " + absPath);
    }
    const deps = [];
    const body = transformModule(absPath, source, deps);
    bodies.set(moduleId(absPath), body);
    for (const d of deps) visit(d);
    order.push(moduleId(absPath));
  }

  visit(ENTRY);
  return { order, bodies };
}

function buildBundle() {
  const { order, bodies } = collectModules();
  const defs = order.map((id) => bodies.get(id)).join("\n\n");
  return [
    "(function () {",
    '"use strict";',
    "var __defs = {};",
    "var __cache = {};",
    "function __require(id) {",
    "  if (Object.prototype.hasOwnProperty.call(__cache, id)) return __cache[id].exports;",
    "  var mod = { exports: {} };",
    "  __cache[id] = mod;",
    "  __defs[id](mod.exports, __require);",
    "  return mod.exports;",
    "}",
    defs,
    '__require("main.js");',
    "})();"
  ].join("\n");
}

function assertSelfContained(html) {
  if (/<script[^>]*\ssrc\s*=/i.test(html)) fail("외부 스크립트 태그가 있습니다.");
  if (/<link\b/i.test(html)) fail("외부 link 태그가 있습니다.");
  if (/@import\s/.test(html)) fail("CSS @import가 있습니다.");
  const urls = html.match(/https?:\/\/[^\s"'`<>)]*/g);
  if (urls) fail("외부 URL이 포함되어 있습니다: " + [...new Set(urls)].slice(0, 5).join(", "));

  // 번들 내부의 </script 문자열은 스크립트를 조기 종료시키므로 금지
  const start = html.indexOf("<script>") + "<script>".length;
  const end = html.lastIndexOf("</script>");
  if (/<\/script/i.test(html.slice(start, end))) fail("번들 내부에 </script 문자열이 있습니다.");
}

function main() {
  const template = readFileSync(TEMPLATE, "utf8");
  if (!template.includes("<!--BUNDLE-->")) fail("템플릿에 <!--BUNDLE--> 자리표시자가 없습니다.");

  const bundle = buildBundle();
  const html = template.replace("<!--BUNDLE-->", () => "<script>\n" + bundle + "\n</script>");

  assertSelfContained(html);

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(OUT_FILE, html, "utf8");
  const kb = (Buffer.byteLength(html, "utf8") / 1024).toFixed(1);
  console.log("[build] " + relative(ROOT, OUT_FILE) + " (" + kb + " KB, 모듈 " + collectModules().order.length + "개)");
}

main();
