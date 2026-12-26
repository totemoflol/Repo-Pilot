import { dependencyAnalyzer } from "./dependencies";
import { documentationAnalyzer } from "./documentation";
import { githubConfigAnalyzer } from "./github-config";
import { licenceAnalyzer } from "./licence";
import { maintenanceAnalyzer } from "./maintenance";
import { testingAnalyzer } from "./testing";
import type { Analyzer } from "./types";

/** Every analyzer that runs, in the order of the report. The weights add up to 100. */
export const analyzers: readonly Analyzer[] = [
  documentationAnalyzer,
  licenceAnalyzer,
  testingAnalyzer,
  dependencyAnalyzer,
  githubConfigAnalyzer,
  maintenanceAnalyzer,
];
