import type { MetricKey } from "./types";

/**
 * Weights used to combine the 7 quality metrics into a single Test Quality
 * Score (TQS). Defaults to a simple average. Kept in its own file so it can
 * later be swapped for expert-elicited or regression-fit weights without
 * touching the calculation code in metrics.ts.
 */
export type MetricWeights = Record<MetricKey, number>;

export const DEFAULT_METRIC_WEIGHTS: MetricWeights = {
  requirementCoverage: 1 / 7,
  domCoverage: 1 / 7,
  uiCoverage: 1 / 7,
  validationCoverage: 1 / 7,
  edgeCaseCoverage: 1 / 7,
  navigationCoverage: 1 / 7,
  semanticConsistency: 1 / 7,
};
