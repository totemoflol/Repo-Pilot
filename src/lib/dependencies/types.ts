import type { Fetched } from "@/lib/github/repository";

export type Ecosystem = "npm" | "PyPI" | "crates.io" | "Go";

export interface Declaration {
  name: string;
  /** Version or range as written in the manifest; empty when none is given. */
  spec: string;
  dev: boolean;
}

export interface ParsedManifest {
  ecosystem: Ecosystem;
  dependencies: Declaration[];
  /** Local, git and URL dependencies, which no registry can be asked about. */
  skipped: number;
  /** Licence the manifest declares. */
  licence?: string;
  /** package.json scripts, needed to understand what CI runs. */
  scripts?: Record<string, string>;
}

export interface Manifest {
  path: string;
  ecosystem: Ecosystem;
  lockfile: string | null;
  parsed: Fetched<ParsedManifest>;
}

export interface Advisory {
  id: string;
  title: string;
  severity: "critical" | "high" | "moderate" | "low" | "unknown";
  url: string;
}

export interface Dependency extends Declaration {
  ecosystem: Ecosystem;
  manifest: string;
  /** Exact version from a lockfile or an exact pin. */
  resolved: string | null;
  /** Version the advisory source was asked about. */
  checkedVersion: string | null;
  latest: Fetched<string>;
  advisories: Fetched<Advisory[]>;
}

export interface DependencyData {
  manifests: Manifest[];
  /** Manifests of ecosystems RepoPilot cannot read yet. */
  unsupported: string[];
  dependencies: Dependency[];
  /** Declared, but beyond the number one scan looks up. */
  notChecked: number;
  skipped: number;
}
