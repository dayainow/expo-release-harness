export type ReleaseSeverity = "pass" | "warning" | "blocker";

export interface ReleaseCheck {
  id: string;
  severity: ReleaseSeverity;
  title: string;
  detail: string;
  recommendation?: string;
}

export interface ExpoReleaseReport {
  projectRoot: string;
  profile: string;
  appName: string;
  summary: {
    total: number;
    passes: number;
    warnings: number;
    blockers: number;
    ready: boolean;
  };
  checks: ReleaseCheck[];
}

export interface AnalyzeExpoReleaseOptions {
  projectRoot: string;
  profile?: string;
  requireOtaRuntimeVersion?: boolean;
}

export interface JsonObject {
  [key: string]: unknown;
}
