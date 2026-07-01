#!/usr/bin/env node
import { analyzeExpoRelease, formatExpoReleaseReport } from "../dist/index.js";

function readArg(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index === -1) {
    return fallback;
  }

  return process.argv[index + 1] ?? fallback;
}

const root = readArg("--root", process.cwd());
const profile = readArg("--profile", "production");
const json = process.argv.includes("--json");

try {
  const report = await analyzeExpoRelease({ projectRoot: root, profile });
  if (json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatExpoReleaseReport(report));
  }

  if (!report.summary.ready) {
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
