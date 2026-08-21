export type ElementCategory =
  | "Input"
  | "Textarea"
  | "Select"
  | "Checkbox"
  | "Radio"
  | "FileUpload"
  | "Button"
  | "Link";

export type DomElementAttrs = {
  required: boolean;
  maxlength: number | null;
  pattern: string | null;
  min: string | null;
  max: string | null;
  disabled: boolean;
  readonly: boolean;
  hidden: boolean;
};

export type DomElement = {
  selector: string;
  tag: string;
  type: string;
  category: ElementCategory;
  label: string;
  attrs: DomElementAttrs;
};

export type Requirement = {
  id: string;
  text: string;
};

export type TestCaseSource = "initial" | "gap" | "validation" | "edge_case";

export type TestCase = {
  id: string;
  target_element: string;
  action: string;
  input_value: string;
  expected_result: string;
  related_requirement: string;
  source: TestCaseSource;
  // Populated by the Element Matcher once a TC has been linked to a concrete DOM element.
  matched_selector?: string | null;
  match_confidence?: number | null;
  match_method?: "fuzzy" | "llm" | "rule" | null;
  // Populated by the Consistency Checker when a matched TC's wording is corrected
  // to align with the DOM label it was actually matched against.
  corrected?: boolean;
  original_expected_result?: string;
};

export type MatchResult = {
  testCaseId: string;
  elementSelector: string;
  confidence: number;
  method: "fuzzy" | "llm" | "rule";
  consistent: boolean;
  consistencyNote?: string;
};

export type MetricKey =
  | "requirementCoverage"
  | "domCoverage"
  | "uiCoverage"
  | "validationCoverage"
  | "edgeCaseCoverage"
  | "navigationCoverage"
  | "semanticConsistency";

export type Metrics = Record<MetricKey, number> & { tqs: number };

export type FilterConfig = {
  gapDetector: boolean;
  validationAugmenter: boolean;
  edgeCaseAugmenter: boolean;
  consistencyChecker: boolean;
};

export const DEFAULT_FILTER_CONFIG: FilterConfig = {
  gapDetector: true,
  validationAugmenter: true,
  edgeCaseAugmenter: true,
  consistencyChecker: true,
};

export type PipelineStageId =
  | "srs_input"
  | "llm_generate"
  | "dom_extract"
  | "dom_filter"
  | "metrics";

export type PipelineStageStatus = "pending" | "running" | "done" | "error";

export type RunSummary = {
  id: string;
  createdAt: string;
  targetUrl: string;
  llmModel: string;
  tqsInitial: number;
  tqsRefined: number;
};

export type RunDetail = {
  id: string;
  createdAt: string;
  targetUrl: string;
  srsText: string;
  domSnapshot: string;
  requirements: Requirement[];
  initialTestCases: TestCase[];
  refinedTestCases: TestCase[];
  metricsInitial: Metrics;
  metricsRefined: Metrics;
  llmModel: string;
  notes: string | null;
  filterConfig: FilterConfig;
};
