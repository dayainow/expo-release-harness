import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { analyzeExpoRelease } from "../dist/index.js";

const execFileAsync = promisify(execFile);

const valid = await analyzeExpoRelease({
  projectRoot: "test/fixtures/valid-expo",
  profile: "production"
});
assert.equal(valid.summary.ready, true);
assert.equal(valid.summary.blockers, 0);

const invalid = await analyzeExpoRelease({
  projectRoot: "test/fixtures/invalid-expo",
  profile: "production"
});
assert.equal(invalid.summary.ready, false);
assert.ok(invalid.summary.blockers >= 3);

const { stdout } = await execFileAsync("node", [
  "bin/expo-release-harness.mjs",
  "--root",
  "test/fixtures/valid-expo",
  "--profile",
  "production"
]);
assert.match(stdout, /READY/);
assert.match(stdout, /Today Library/);

console.log("expo-release-harness: 3 checks passed");
