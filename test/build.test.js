import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("the built package loads on its own and the script tag version has no imports", async () => {
  execFileSync(process.execPath, ["scripts/build.js"]);
  const { adoptMochi } = await import("../dist/index.js");
  assert.equal(typeof adoptMochi(), "function");
  for (const file of ["dist/index.js", "docs/mochi.js"]) {
    const built = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(built, /^import /m);
    assert.match(built, /function createBallGame/);
  }
});
