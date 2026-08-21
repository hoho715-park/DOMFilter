import type { DomElement, MatchResult, Metrics, Requirement, TestCase } from "./types";
import { DEFAULT_METRIC_WEIGHTS, type MetricWeights } from "./metricWeights";

/** An element has "validation" semantics worth a dedicated Test Case. */
export function hasValidationAttrs(el: DomElement): boolean {
  return (
    el.attrs.required ||
    el.attrs.maxlength !== null ||
    el.attrs.pattern !== null ||
    el.attrs.min !== null ||
    el.attrs.max !== null ||
    el.type === "email"
  );
}

/** An element is an "edge case" worth a dedicated Test Case. */
export function isEdgeCaseElement(el: DomElement): boolean {
  return el.attrs.hidden || el.attrs.disabled || el.attrs.readonly;
}

function safeDivide(numerator: number, denominator: number): number {
  return denominator === 0 ? 1 : numerator / denominator;
}

function coveredSelectors(matches: MatchResult[]): Set<string> {
  return new Set(matches.map((m) => m.elementSelector));
}

/** distinct(related_requirement in TCs) / total requirements */
export function requirementCoverage(testCases: TestCase[], requirements: Requirement[]): number {
  const covered = new Set(
    testCases.map((tc) => tc.related_requirement).filter((r) => r && r.length > 0)
  );
  return safeDivide(covered.size, requirements.length);
}

/** covered elements / total testable elements */
export function domCoverage(elements: DomElement[], matches: MatchResult[]): number {
  const covered = coveredSelectors(matches);
  const coveredCount = elements.filter((e) => covered.has(e.selector)).length;
  return safeDivide(coveredCount, elements.length);
}

/** average of per-category (covered / total), only over categories present */
export function uiCoverage(elements: DomElement[], matches: MatchResult[]): number {
  const covered = coveredSelectors(matches);
  const byCategory = new Map<string, { total: number; covered: number }>();
  for (const el of elements) {
    const bucket = byCategory.get(el.category) ?? { total: 0, covered: 0 };
    bucket.total += 1;
    if (covered.has(el.selector)) bucket.covered += 1;
    byCategory.set(el.category, bucket);
  }
  if (byCategory.size === 0) return 1;
  const ratios = Array.from(byCategory.values()).map((b) => safeDivide(b.covered, b.total));
  return ratios.reduce((sum, r) => sum + r, 0) / ratios.length;
}

/** covered validation-attr elements / total validation-attr elements */
export function validationCoverage(elements: DomElement[], matches: MatchResult[]): number {
  const covered = coveredSelectors(matches);
  const validationEls = elements.filter(hasValidationAttrs);
  const coveredCount = validationEls.filter((e) => covered.has(e.selector)).length;
  return safeDivide(coveredCount, validationEls.length);
}

/** covered hidden/disabled/readonly elements / total such elements */
export function edgeCaseCoverage(elements: DomElement[], matches: MatchResult[]): number {
  const covered = coveredSelectors(matches);
  const edgeEls = elements.filter(isEdgeCaseElement);
  const coveredCount = edgeEls.filter((e) => covered.has(e.selector)).length;
  return safeDivide(coveredCount, edgeEls.length);
}

/** covered Link elements / total Link elements */
export function navigationCoverage(elements: DomElement[], matches: MatchResult[]): number {
  const covered = coveredSelectors(matches);
  const linkEls = elements.filter((e) => e.category === "Link");
  const coveredCount = linkEls.filter((e) => covered.has(e.selector)).length;
  return safeDivide(coveredCount, linkEls.length);
}

/** consistent matched elements / total matched elements */
export function semanticConsistency(matches: MatchResult[]): number {
  if (matches.length === 0) return 1;
  const consistentCount = matches.filter((m) => m.consistent).length;
  return consistentCount / matches.length;
}

export function computeTQS(
  metrics: Omit<Metrics, "tqs">,
  weights: MetricWeights = DEFAULT_METRIC_WEIGHTS
): number {
  const keys = Object.keys(weights) as (keyof MetricWeights)[];
  const weightSum = keys.reduce((sum, k) => sum + weights[k], 0) || 1;
  const weighted = keys.reduce((sum, k) => sum + metrics[k] * weights[k], 0);
  return weighted / weightSum;
}

export function computeAllMetrics(
  testCases: TestCase[],
  elements: DomElement[],
  requirements: Requirement[],
  matches: MatchResult[],
  weights: MetricWeights = DEFAULT_METRIC_WEIGHTS
): Metrics {
  const base: Omit<Metrics, "tqs"> = {
    requirementCoverage: requirementCoverage(testCases, requirements),
    domCoverage: domCoverage(elements, matches),
    uiCoverage: uiCoverage(elements, matches),
    validationCoverage: validationCoverage(elements, matches),
    edgeCaseCoverage: edgeCaseCoverage(elements, matches),
    navigationCoverage: navigationCoverage(elements, matches),
    semanticConsistency: semanticConsistency(matches),
  };
  return { ...base, tqs: computeTQS(base, weights) };
}
