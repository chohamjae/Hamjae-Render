// The dependency lock is scoped to the editor. Only a clean development checkout
// needs npm access. The generated file includes the worker and its dependencies.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const studio = new URL("../studio/", import.meta.url);
const options = { cwd: fileURLToPath(studio), stdio: "inherit" };
const pkg = JSON.parse(readFileSync(new URL("package.json", studio), "utf8"));
const packages = { ...pkg.dependencies, ...pkg.devDependencies };
const installed = Object.entries(packages).every(([name, version]) => {
  const file = new URL("node_modules/" + name + "/package.json", studio);
  return existsSync(file) && JSON.parse(readFileSync(file, "utf8")).version === version;
});
if (!installed) {
  if (!process.env.npm_execpath) throw Error("프로젝트 루트에서 npm run build를 실행하세요.");
  execFileSync(process.execPath, [process.env.npm_execpath, "ci", "--include=dev", "--no-audit", "--no-fund"], options);
}
execFileSync(process.execPath, ["build.mjs"], options);
