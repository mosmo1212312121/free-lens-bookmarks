const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");

test("npm pack excludes stray build outputs, source maps and nested files", (t) => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "freelens-pack-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  fs.copyFileSync(path.join(__dirname, "../package.json"), path.join(cwd, "package.json"));
  fs.mkdirSync(path.join(cwd, "dist/tmp"), { recursive: true });
  for (const file of ["main.js", "renderer.js", "extra.js", "main.js.map", "tmp/debug.json"]) {
    fs.writeFileSync(path.join(cwd, "dist", file), "");
  }
  const [pack] = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--json", "--offline", "--ignore-scripts"], { cwd, encoding: "utf8" }));
  assert.deepEqual(pack.files.map(file => file.path).sort(), ["dist/main.js", "dist/renderer.js", "package.json"]);
});
