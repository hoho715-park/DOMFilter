import { extractDomElements } from "./domExtractor";
import { runDomFilter } from "./domFilter";
import { generateInitialTestCases, LLM_MODEL } from "./llm";
import { computeAllMetrics } from "./metrics";
import { prisma } from "./prisma";
import {
  DEFAULT_FILTER_CONFIG,
  type FilterConfig,
  type PipelineStageId,
  type PipelineStageStatus,
  type RunDetail,
} from "./types";

export type PipelineEvent =
  | { type: "stage"; stage: PipelineStageId; status: PipelineStageStatus }
  | { type: "log"; message: string }
  | { type: "done"; run: RunDetail }
  | { type: "error"; message: string; stage: PipelineStageId };

export type PipelineInput = {
  targetUrl: string;
  srsText: string;
  filterConfig?: FilterConfig;
};

function isValidUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export async function runPipeline(
  input: PipelineInput,
  emit: (event: PipelineEvent) => void
): Promise<void> {
  const filterConfig = input.filterConfig ?? DEFAULT_FILTER_CONFIG;

  // Stage 1: SRS / input validation
  emit({ type: "stage", stage: "srs_input", status: "running" });
  const srsText = input.srsText?.trim();
  const targetUrl = input.targetUrl?.trim();
  if (!srsText) {
    emit({ type: "error", message: "SRS 텍스트를 입력해주세요.", stage: "srs_input" });
    return;
  }
  if (!targetUrl || !isValidUrl(targetUrl)) {
    emit({ type: "error", message: `"${targetUrl}"은(는) 유효한 http(s) URL이 아닙니다.`, stage: "srs_input" });
    return;
  }
  emit({ type: "log", message: `대상 URL: ${targetUrl}` });
  emit({ type: "log", message: `SRS 길이: ${srsText.length}자` });
  emit({ type: "stage", stage: "srs_input", status: "done" });

  // Stage 2: LLM generation of requirements + initial test cases
  emit({ type: "stage", stage: "llm_generate", status: "running" });
  let requirements, initialTestCases;
  try {
    const result = await generateInitialTestCases(srsText);
    requirements = result.requirements;
    initialTestCases = result.testCases;
    emit({
      type: "log",
      message: `요구사항 ${requirements.length}개, 초기 Test Case ${initialTestCases.length}개 생성 완료.`,
    });
  } catch (err) {
    emit({
      type: "error",
      message: `LLM 생성 실패: ${err instanceof Error ? err.message : String(err)}`,
      stage: "llm_generate",
    });
    return;
  }
  emit({ type: "stage", stage: "llm_generate", status: "done" });

  // Stage 3: DOM extraction via Playwright
  emit({ type: "stage", stage: "dom_extract", status: "running" });
  let elements, elementsForLlm;
  try {
    const result = await extractDomElements(targetUrl);
    elements = result.elements;
    elementsForLlm = result.elementsForLlm;
    emit({
      type: "log",
      message: `${targetUrl}에서 테스트 가능한 DOM 요소 ${elements.length}개 추출 완료${
        elements.length > elementsForLlm.length ? ` (상위 ${elementsForLlm.length}개만 LLM 단계로 전달)` : ""
      }.`,
    });
  } catch (err) {
    emit({
      type: "error",
      message: `DOM 추출 실패: ${err instanceof Error ? err.message : String(err)}`,
      stage: "dom_extract",
    });
    return;
  }
  emit({ type: "stage", stage: "dom_extract", status: "done" });

  // Stage 4: DOM Filter (Element Matcher, Gap Detector, Validation/Edge Case
  // Augmenters, Consistency Checker)
  emit({ type: "stage", stage: "dom_filter", status: "running" });
  let initialMatches, refinedTestCases, refinedMatches;
  try {
    const result = await runDomFilter({
      testCases: initialTestCases,
      elements,
      elementsForLlm,
      requirements,
      filterConfig,
      log: (message) => emit({ type: "log", message }),
    });
    initialMatches = result.initialMatches;
    refinedTestCases = result.refinedTestCases;
    refinedMatches = result.refinedMatches;
  } catch (err) {
    emit({
      type: "error",
      message: `DOM Filter 실패: ${err instanceof Error ? err.message : String(err)}`,
      stage: "dom_filter",
    });
    return;
  }
  emit({ type: "stage", stage: "dom_filter", status: "done" });

  // Stage 5: deterministic quality metric computation
  emit({ type: "stage", stage: "metrics", status: "running" });
  const metricsInitial = computeAllMetrics(initialTestCases, elements, requirements, initialMatches);
  const metricsRefined = computeAllMetrics(refinedTestCases, elements, requirements, refinedMatches);
  emit({
    type: "log",
    message: `TQS: ${metricsInitial.tqs.toFixed(3)} → ${metricsRefined.tqs.toFixed(3)} (${
      metricsRefined.tqs >= metricsInitial.tqs ? "+" : ""
    }${((metricsRefined.tqs - metricsInitial.tqs) * 100).toFixed(1)}점)`,
  });

  const run = await prisma.run.create({
    data: {
      targetUrl,
      srsText,
      domSnapshot: JSON.stringify(elements),
      requirements: JSON.stringify(requirements),
      initialTestCases: JSON.stringify(initialTestCases),
      refinedTestCases: JSON.stringify(refinedTestCases),
      metricsInitial: JSON.stringify(metricsInitial),
      metricsRefined: JSON.stringify(metricsRefined),
      llmModel: LLM_MODEL,
      filterConfig: JSON.stringify(filterConfig),
    },
  });
  emit({ type: "stage", stage: "metrics", status: "done" });

  emit({
    type: "done",
    run: {
      id: run.id,
      createdAt: run.createdAt.toISOString(),
      targetUrl: run.targetUrl,
      srsText: run.srsText,
      domSnapshot: run.domSnapshot,
      requirements,
      initialTestCases,
      refinedTestCases,
      metricsInitial,
      metricsRefined,
      llmModel: run.llmModel,
      notes: run.notes,
      filterConfig,
    },
  });
}
