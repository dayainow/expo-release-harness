import { access, readFile } from "node:fs/promises";
import path from "node:path";
import type {
  AnalyzeExpoReleaseOptions,
  ExpoReleaseReport,
  JsonObject,
  ReleaseCheck
} from "./types.js";

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function readJson(filePath: string): Promise<JsonObject | null> {
  if (!(await fileExists(filePath))) {
    return null;
  }

  const raw = await readFile(filePath, "utf8");
  return JSON.parse(raw) as JsonObject;
}

function asObject(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonObject)
    : {};
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function addCheck(checks: ReleaseCheck[], check: ReleaseCheck): void {
  checks.push(check);
}

function pass(id: string, title: string, detail: string): ReleaseCheck {
  return { id, severity: "pass", title, detail };
}

function warning(
  id: string,
  title: string,
  detail: string,
  recommendation?: string
): ReleaseCheck {
  return { id, severity: "warning", title, detail, recommendation };
}

function blocker(
  id: string,
  title: string,
  detail: string,
  recommendation?: string
): ReleaseCheck {
  return { id, severity: "blocker", title, detail, recommendation };
}

function getPlatformValue(profile: JsonObject, platform: "ios" | "android", key: string): unknown {
  const platformProfile = asObject(profile[platform]);
  return platformProfile[key] ?? profile[key];
}

export async function analyzeExpoRelease(
  options: AnalyzeExpoReleaseOptions
): Promise<ExpoReleaseReport> {
  const projectRoot = path.resolve(options.projectRoot);
  const profileName = options.profile ?? "production";
  const checks: ReleaseCheck[] = [];

  const packageJson = await readJson(path.join(projectRoot, "package.json"));
  const appJson = await readJson(path.join(projectRoot, "app.json"));
  const easJson = await readJson(path.join(projectRoot, "eas.json"));
  const appConfigJsExists =
    (await fileExists(path.join(projectRoot, "app.config.js"))) ||
    (await fileExists(path.join(projectRoot, "app.config.ts")));

  if (!packageJson) {
    addCheck(
      checks,
      blocker(
        "package-json",
        "package.json is missing",
        "The release harness could not find package.json.",
        "Run this from the Expo project root or pass --root."
      )
    );
  } else {
    addCheck(checks, pass("package-json", "package.json found", "Project metadata is readable."));
  }

  if (!appJson && appConfigJsExists) {
    addCheck(
      checks,
      warning(
        "expo-config-dynamic",
        "Dynamic Expo config detected",
        "app.config.js/ts exists, so this harness cannot evaluate computed values without running project code.",
        "Export a static app.json for CI checks or add a generated fixture for release validation."
      )
    );
  }

  const expo = asObject(appJson?.expo ?? appJson);
  const name = asString(expo.name);
  const slug = asString(expo.slug);
  const version = asString(expo.version);
  const ios = asObject(expo.ios);
  const android = asObject(expo.android);
  const updates = asObject(expo.updates);
  const runtimeVersion = expo.runtimeVersion;

  if (!appJson) {
    addCheck(
      checks,
      blocker(
        "expo-config",
        "Expo config is missing",
        "No app.json was found.",
        "Add app.json or generate a release fixture from app.config.ts."
      )
    );
  } else {
    addCheck(checks, pass("expo-config", "Expo config found", "app.json is readable."));
  }

  if (name && slug && version) {
    addCheck(checks, pass("app-identity", "App identity is complete", `${name} (${slug}) v${version}`));
  } else {
    addCheck(
      checks,
      blocker(
        "app-identity",
        "App identity is incomplete",
        "expo.name, expo.slug, and expo.version are required for predictable release notes.",
        "Fill name, slug, and version before submitting a build."
      )
    );
  }

  const bundleIdentifier = asString(ios.bundleIdentifier);
  const androidPackage = asString(android.package);
  if (bundleIdentifier && androidPackage) {
    addCheck(
      checks,
      pass(
        "native-identifiers",
        "Native identifiers are configured",
        `iOS ${bundleIdentifier}, Android ${androidPackage}`
      )
    );
  } else {
    addCheck(
      checks,
      blocker(
        "native-identifiers",
        "Native identifiers are missing",
        "ios.bundleIdentifier and android.package must be stable before store release.",
        "Set both identifiers in app.json."
      )
    );
  }

  if (options.requireOtaRuntimeVersion ?? true) {
    const hasUpdateUrl = Boolean(asString(updates.url));
    if (hasUpdateUrl && !runtimeVersion) {
      addCheck(
        checks,
        blocker(
          "ota-runtime-version",
          "OTA runtimeVersion is missing",
          "EAS Update is configured but expo.runtimeVersion is not set.",
          "Use a runtimeVersion policy or explicit runtime version before publishing OTA updates."
        )
      );
    } else if (hasUpdateUrl) {
      addCheck(
        checks,
        pass("ota-runtime-version", "OTA runtimeVersion is configured", "Runtime compatibility can be gated.")
      );
    } else {
      addCheck(
        checks,
        warning(
          "ota-runtime-version",
          "EAS Update URL is not configured",
          "OTA checks are limited because expo.updates.url is absent.",
          "Run eas update:configure when OTA updates are part of the release flow."
        )
      );
    }
  }

  if (!easJson) {
    addCheck(
      checks,
      blocker(
        "eas-json",
        "eas.json is missing",
        "EAS Build profiles could not be evaluated.",
        "Add eas.json with build and submit profiles."
      )
    );
  } else {
    addCheck(checks, pass("eas-json", "eas.json found", "EAS config is readable."));
  }

  const buildProfiles = asObject(easJson?.build);
  const buildProfile = asObject(buildProfiles[profileName]);
  if (Object.keys(buildProfile).length === 0) {
    addCheck(
      checks,
      blocker(
        "build-profile",
        `Build profile '${profileName}' is missing`,
        "The requested EAS Build profile was not found.",
        `Add build.${profileName} in eas.json.`
      )
    );
  } else {
    addCheck(checks, pass("build-profile", `Build profile '${profileName}' found`, "Release build profile exists."));
  }

  const iosDistribution = asString(getPlatformValue(buildProfile, "ios", "distribution"));
  const androidDistribution = asString(getPlatformValue(buildProfile, "android", "distribution"));
  const distribution = asString(buildProfile.distribution);
  const storeReady =
    distribution === "store" || iosDistribution === "store" || androidDistribution === "store";
  if (storeReady) {
    addCheck(checks, pass("store-distribution", "Store distribution is configured", "Build output targets stores."));
  } else if (Object.keys(buildProfile).length > 0) {
    addCheck(
      checks,
      warning(
        "store-distribution",
        "Build profile does not target store distribution",
        "The selected build profile is not explicitly configured with distribution: store.",
        "Use a production profile with store distribution for App Store / Play Store submission."
      )
    );
  }

  const channel = asString(buildProfile.channel);
  if (channel) {
    addCheck(checks, pass("update-channel", "EAS update channel is set", `channel: ${channel}`));
  } else if (Object.keys(buildProfile).length > 0) {
    addCheck(
      checks,
      warning(
        "update-channel",
        "EAS update channel is missing",
        "Builds without an explicit channel are harder to reason about for OTA rollout.",
        "Set build.production.channel, for example 'production'."
      )
    );
  }

  const submitProfiles = asObject(easJson?.submit);
  const submitProfile = asObject(submitProfiles[profileName]);
  if (Object.keys(submitProfile).length > 0) {
    addCheck(checks, pass("submit-profile", `Submit profile '${profileName}' found`, "Store submit config exists."));
  } else {
    addCheck(
      checks,
      warning(
        "submit-profile",
        `Submit profile '${profileName}' is missing`,
        "EAS Submit can still be run manually, but CI cannot validate the store submit intent.",
        `Add submit.${profileName} in eas.json.`
      )
    );
  }

  const scripts = asObject(packageJson?.scripts);
  const releaseScripts = ["release:check", "eas:build", "eas:submit"].filter((script) => scripts[script]);
  if (releaseScripts.length > 0) {
    addCheck(
      checks,
      pass("release-scripts", "Release scripts are discoverable", `Found ${releaseScripts.join(", ")}.`)
    );
  } else if (packageJson) {
    addCheck(
      checks,
      warning(
        "release-scripts",
        "Release scripts are missing",
        "A teammate cannot discover the release flow from package.json.",
        "Add release:check, eas:build, or eas:submit scripts."
      )
    );
  }

  const blockers = checks.filter((check) => check.severity === "blocker").length;
  const warnings = checks.filter((check) => check.severity === "warning").length;
  const passes = checks.filter((check) => check.severity === "pass").length;

  return {
    projectRoot,
    profile: profileName,
    appName: name || slug || path.basename(projectRoot),
    summary: {
      total: checks.length,
      passes,
      warnings,
      blockers,
      ready: blockers === 0
    },
    checks
  };
}

export function formatExpoReleaseReport(report: ExpoReleaseReport): string {
  const lines = [
    `Expo Release Harness: ${report.appName}`,
    `Profile: ${report.profile}`,
    `Result: ${report.summary.ready ? "READY" : "BLOCKED"} (${report.summary.passes} pass, ${report.summary.warnings} warning, ${report.summary.blockers} blocker)`,
    ""
  ];

  for (const check of report.checks) {
    const marker =
      check.severity === "pass" ? "PASS" : check.severity === "warning" ? "WARN" : "BLOCK";
    lines.push(`[${marker}] ${check.title}`);
    lines.push(`  ${check.detail}`);
    if (check.recommendation) {
      lines.push(`  -> ${check.recommendation}`);
    }
  }

  return lines.join("\n");
}
