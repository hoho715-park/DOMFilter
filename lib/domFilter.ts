import { fuzzyMatchScore } from "./similarity";
import { hasValidationAttrs, isEdgeCaseElement } from "./metrics";
import {
  checkConsistencyWithLlm,
  matchElementsWithLlm,
  type ConsistencyCheckInput,
} from "./llm";
import type { DomElement, FilterConfig, MatchResult, Requirement, TestCase } from "./types";

const FUZZY_MATCH_THRESHOLD = 0.45;

/** Short description used for fuzzy label matching — just the element reference itself. */
function fuzzyMatchText(tc: TestCase): string {
  return tc.target_element;
}

/** Richer description used as LLM context, where more surrounding intent helps. */
function testCaseDescription(tc: TestCase): string {
  return `${tc.target_element} ${tc.action} ${tc.expected_result}`;
}

/**
 * Element Matcher: fuzzy-matches every test case against the DOM elements by
 * label similarity. Test cases that don't clear the confidence threshold are
 * escalated to the LLM for a semantic match.
 */
export async function matchTestCases(
  testCases: TestCase[],
  elements: DomElement[],
  elementsForLlm: DomElement[] = elements,
  log: (msg: string) => void = () => {}
): Promise<MatchResult[]> {
  if (testCases.length === 0 || elements.length === 0) return [];

  const matches: MatchResult[] = [];
  const ambiguous: TestCase[] = [];

  for (const tc of testCases) {
    let best: { el: DomElement; score: number } | null = null;
    for (const el of elements) {
      const score = fuzzyMatchScore(fuzzyMatchText(tc), el.label);
      if (!best || score > best.score) best = { el, score };
    }
    if (best && best.score >= FUZZY_MATCH_THRESHOLD) {
      matches.push({
        testCaseId: tc.id,
        elementSelector: best.el.selector,
        confidence: best.score,
        method: "fuzzy",
        consistent: true,
      });
    } else {
      ambiguous.push(tc);
    }
  }

  log(
    `Element Matcher: ${testCases.length}개 중 ${matches.length}개를 유사도 기반으로 매칭, ${ambiguous.length}개는 LLM 의미 매칭으로 전달.`
  );

  if (ambiguous.length > 0) {
    try {
      const llmResults = await matchElementsWithLlm(
        ambiguous.map((tc) => ({ testCaseId: tc.id, targetElementDescription: testCaseDescription(tc) })),
        elementsForLlm
      );
      const validSelectors = new Set(elements.map((e) => e.selector));
      for (const r of llmResults) {
        if (r.elementSelector && validSelectors.has(r.elementSelector) && r.confidence >= 0.5) {
          matches.push({
            testCaseId: r.testCaseId,
            elementSelector: r.elementSelector,
            confidence: r.confidence,
            method: "llm",
            consistent: true,
          });
        }
      }
      log(`Element Matcher (LLM fallback): ${llmResults.filter((r) => r.elementSelector).length}건 추가 매칭 완료.`);
    } catch (err) {
      log(`Element Matcher (LLM fallback) 실패, 유사도 매칭 결과만 사용: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return matches;
}

export function applyMatchesToTestCases(testCases: TestCase[], matches: MatchResult[]): TestCase[] {
  const byId = new Map(matches.map((m) => [m.testCaseId, m]));
  return testCases.map((tc) => {
    const m = byId.get(tc.id);
    if (!m) return tc;
    return {
      ...tc,
      matched_selector: m.elementSelector,
      match_confidence: m.confidence,
      match_method: m.method,
    };
  });
}

/** Gap Detector: testable elements that no test case was matched to. */
export function detectGaps(elements: DomElement[], matches: MatchResult[]): DomElement[] {
  const covered = new Set(matches.map((m) => m.elementSelector));
  return elements.filter((e) => !covered.has(e.selector));
}

function nextId(prefix: string, existingIds: Set<string>, idx: number): string {
  let id = `${prefix}-${idx}`;
  let n = idx;
  while (existingIds.has(id)) {
    n += 1;
    id = `${prefix}-${n}`;
  }
  existingIds.add(id);
  return id;
}

/**
 * Validation Augmenter: rule-based Test Case templates for gap elements that
 * carry validation-relevant attributes (required/maxlength/pattern/min/max/email).
 */
export function generateValidationTestCases(
  gapElements: DomElement[],
  existingIds: Set<string>
): TestCase[] {
  const targets = gapElements.filter(hasValidationAttrs);
  const testCases: TestCase[] = [];
  let idx = 1;
  for (const el of targets) {
    const rules: string[] = [];
    if (el.attrs.required) rules.push("필수 입력 항목임");
    if (el.attrs.maxlength !== null) rules.push(`최대 길이 ${el.attrs.maxlength}자 제한이 있음`);
    if (el.attrs.pattern) rules.push(`패턴(${el.attrs.pattern})을 만족해야 함`);
    if (el.attrs.min !== null) rules.push(`최솟값 ${el.attrs.min} 제한이 있음`);
    if (el.attrs.max !== null) rules.push(`최댓값 ${el.attrs.max} 제한이 있음`);
    if (el.type === "email") rules.push("유효한 이메일 형식이어야 함");

    const action = el.attrs.required
      ? `"${el.label}"을(를) 비워둔 채 폼을 제출한다`
      : `"${el.label}"에 제약 조건(${rules.join(", ")})을 위반하는 값을 입력하고 제출한다`;
    const expected = `"${el.label}"은(는) ${rules.join(", ")} 조건 때문에 유효성 검증 오류가 표시된다`;

    testCases.push({
      id: nextId("TC-VAL", existingIds, idx++),
      target_element: el.label,
      action,
      input_value: el.attrs.required ? "" : "invalid",
      expected_result: expected,
      related_requirement: "",
      source: "validation",
      matched_selector: el.selector,
      match_confidence: 1,
      match_method: "rule",
    });
  }
  return testCases;
}

/**
 * Edge Case Augmenter: rule-based Test Case templates for gap elements that
 * are hidden, disabled, or readonly.
 */
export function generateEdgeCaseTestCases(
  gapElements: DomElement[],
  existingIds: Set<string>
): TestCase[] {
  const targets = gapElements.filter(isEdgeCaseElement);
  const testCases: TestCase[] = [];
  let idx = 1;
  for (const el of targets) {
    const states: string[] = [];
    if (el.attrs.hidden) states.push("숨김");
    if (el.attrs.disabled) states.push("비활성화");
    if (el.attrs.readonly) states.push("읽기 전용");

    testCases.push({
      id: nextId("TC-EDGE", existingIds, idx++),
      target_element: el.label,
      action: `현재 ${states.join(", ")} 상태인 "${el.label}"의 상태와 동작을 확인한다`,
      input_value: "",
      expected_result: `"${el.label}"은(는) ${states.join(", ")} 상태를 유지하며, 해당 상태에서는 상호작용/제출이 불가능해야 하고 의도된 UI 동작과 일치해야 한다`,
      related_requirement: "",
      source: "edge_case",
      matched_selector: el.selector,
      match_confidence: 1,
      match_method: "rule",
    });
  }
  return testCases;
}

/**
 * Consistency Checker: flags matched test cases whose wording semantically
 * disagrees with the DOM label of the element they were matched to, and
 * proposes DOM-label-based corrections.
 */
export async function checkConsistency(
  matches: MatchResult[],
  testCases: TestCase[],
  elements: DomElement[],
  log: (msg: string) => void = () => {}
): Promise<{ matches: MatchResult[]; correctedTestCases: TestCase[] }> {
  const tcById = new Map(testCases.map((tc) => [tc.id, tc]));
  const elBySelector = new Map(elements.map((e) => [e.selector, e]));

  const pairs: ConsistencyCheckInput[] = [];
  for (const m of matches) {
    const tc = tcById.get(m.testCaseId);
    const el = elBySelector.get(m.elementSelector);
    if (!tc || !el) continue;
    pairs.push({
      testCaseId: tc.id,
      expectedResult: tc.expected_result,
      targetElementDescription: tc.target_element,
      domLabel: el.label,
    });
  }

  if (pairs.length === 0) return { matches, correctedTestCases: testCases };

  let results;
  try {
    results = await checkConsistencyWithLlm(pairs);
  } catch (err) {
    log(`Consistency Checker 실패, 모든 매칭을 일관된 것으로 간주: ${err instanceof Error ? err.message : String(err)}`);
    return { matches, correctedTestCases: testCases };
  }

  const resultById = new Map(results.map((r) => [r.testCaseId, r]));
  const updatedMatches = matches.map((m) => {
    const r = resultById.get(m.testCaseId);
    if (!r) return m;
    return { ...m, consistent: r.consistent, consistencyNote: r.note };
  });

  const correctedTestCases = testCases.map((tc) => {
    const r = resultById.get(tc.id);
    if (!r || r.consistent || !r.correctedExpectedResult) return tc;
    return {
      ...tc,
      expected_result: r.correctedExpectedResult,
      corrected: true,
      original_expected_result: tc.expected_result,
    };
  });

  const inconsistentCount = results.filter((r) => !r.consistent).length;
  log(`Consistency Checker: 불일치 매칭 ${inconsistentCount}건 발견, 정정 문구를 제안한 항목에 반영.`);

  return { matches: updatedMatches, correctedTestCases };
}

export type DomFilterResult = {
  initialMatches: MatchResult[];
  refinedTestCases: TestCase[];
  refinedMatches: MatchResult[];
};

export async function runDomFilter(params: {
  testCases: TestCase[];
  elements: DomElement[];
  elementsForLlm?: DomElement[];
  requirements: Requirement[];
  filterConfig: FilterConfig;
  log?: (msg: string) => void;
}): Promise<DomFilterResult> {
  const { testCases, elements, filterConfig } = params;
  const elementsForLlm = params.elementsForLlm ?? elements;
  const log = params.log ?? (() => {});

  const rawInitialMatches = await matchTestCases(testCases, elements, elementsForLlm, log);
  let workingTestCases = applyMatchesToTestCases(testCases, rawInitialMatches);

  const existingIds = new Set(testCases.map((tc) => tc.id));

  const gaps = filterConfig.gapDetector ? detectGaps(elements, rawInitialMatches) : [];
  if (filterConfig.gapDetector) {
    log(`Gap Detector: DOM 요소 ${elements.length}개 중 ${gaps.length}개가 어떤 Test Case와도 매칭되지 않음.`);
  }

  const newTestCases: TestCase[] = [];
  if (filterConfig.validationAugmenter) {
    const vtcs = generateValidationTestCases(gaps, existingIds);
    log(`Validation Augmenter: 매칭되지 않은 검증 속성 요소에 대해 새 Test Case ${vtcs.length}개 생성.`);
    newTestCases.push(...vtcs);
  }
  if (filterConfig.edgeCaseAugmenter) {
    const etcs = generateEdgeCaseTestCases(gaps, existingIds);
    log(`Edge Case Augmenter: 매칭되지 않은 hidden/disabled/readonly 요소에 대해 새 Test Case ${etcs.length}개 생성.`);
    newTestCases.push(...etcs);
  }

  const ruleMatches: MatchResult[] = newTestCases.map((tc) => ({
    testCaseId: tc.id,
    elementSelector: tc.matched_selector!,
    confidence: 1,
    method: "rule",
    consistent: true,
  }));

  let initialMatchesFinal = rawInitialMatches;
  if (filterConfig.consistencyChecker) {
    const { matches: checkedMatches, correctedTestCases } = await checkConsistency(
      rawInitialMatches,
      workingTestCases,
      elements,
      log
    );
    initialMatchesFinal = checkedMatches;
    workingTestCases = correctedTestCases;
  }

  // Corrected wording resolves the inconsistency, so the refined view of the
  // same match is treated as consistent.
  const refinedMatchesFromInitial = initialMatchesFinal.map((m) => {
    const tc = workingTestCases.find((t) => t.id === m.testCaseId);
    if (tc?.corrected) return { ...m, consistent: true };
    return m;
  });

  const refinedTestCases = [...workingTestCases, ...newTestCases];
  const refinedMatches = [...refinedMatchesFromInitial, ...ruleMatches];

  return {
    initialMatches: initialMatchesFinal,
    refinedTestCases,
    refinedMatches,
  };
}
