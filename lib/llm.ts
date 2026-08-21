import Anthropic from "@anthropic-ai/sdk";
import type { DomElement, Requirement, TestCase } from "./types";

export const LLM_MODEL = "claude-sonnet-4-5";

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set. Add it to .env (see .env.example) before running a pipeline."
    );
  }
  if (!client) {
    client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return client;
}

/** Extracts the first well-formed JSON value from an LLM text response. */
function extractJson<T>(text: string): T {
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1] : text;

  const firstObj = candidate.indexOf("{");
  const firstArr = candidate.indexOf("[");
  let start = -1;
  let openChar = "{";
  let closeChar = "}";
  if (firstObj === -1 && firstArr === -1) {
    throw new Error("LLM response did not contain JSON");
  }
  if (firstArr !== -1 && (firstObj === -1 || firstArr < firstObj)) {
    start = firstArr;
    openChar = "[";
    closeChar = "]";
  } else {
    start = firstObj;
  }

  let depth = 0;
  let end = -1;
  for (let i = start; i < candidate.length; i++) {
    if (candidate[i] === openChar) depth++;
    else if (candidate[i] === closeChar) {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) throw new Error("LLM response contained malformed JSON");

  const jsonSlice = candidate.slice(start, end + 1);
  try {
    return JSON.parse(jsonSlice) as T;
  } catch (err) {
    throw new Error(
      `Failed to parse LLM JSON response: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

async function callLlm(system: string, user: string, maxTokens = 4096): Promise<string> {
  const anthropic = getClient();
  const message = await anthropic.messages.create({
    model: LLM_MODEL,
    max_tokens: maxTokens,
    system,
    messages: [{ role: "user", content: user }],
  });
  const textBlock = message.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("LLM response did not contain a text block");
  }
  return textBlock.text;
}

type RawInitialGeneration = {
  requirements: { id: string; text: string }[];
  test_cases: {
    id: string;
    target_element: string;
    action: string;
    input_value: string;
    expected_result: string;
    related_requirement: string;
  }[];
};

export async function generateInitialTestCases(
  srsText: string
): Promise<{ requirements: Requirement[]; testCases: TestCase[] }> {
  const system = `You are a senior QA engineer generating black-box functional test cases from a Software Requirements Specification (SRS). You have not seen the actual web page yet, so you must infer plausible UI elements from the requirements text alone. Respond with ONLY a single JSON object matching this exact TypeScript type, no prose, no markdown fences:

{
  "requirements": [{ "id": string, "text": string }],
  "test_cases": [{
    "id": string,
    "target_element": string,   // your best guess at a human description of the UI element under test, e.g. "email input field"
    "action": string,           // e.g. "Enter invalid email format and submit"
    "input_value": string,      // concrete example input, "" if not applicable
    "expected_result": string,  // observable expected outcome
    "related_requirement": string // must match one of the requirements[].id above
  }]
}

Generate one requirement per distinct functional statement in the SRS, and at least one test case per requirement (more for requirements with multiple validation rules). IDs should be short stable slugs like "REQ-1", "TC-1". All human-readable string values (requirements[].text, target_element, action, expected_result) must be written in Korean (한국어), regardless of the SRS's original language.`;

  const user = `SRS:\n"""\n${srsText}\n"""\n\nGenerate the requirements and initial test cases now.`;

  const text = await callLlm(system, user, 8192);
  const raw = extractJson<RawInitialGeneration>(text);

  const requirements: Requirement[] = raw.requirements.map((r) => ({ id: r.id, text: r.text }));
  const testCases: TestCase[] = raw.test_cases.map((tc) => ({
    id: tc.id,
    target_element: tc.target_element,
    action: tc.action,
    input_value: tc.input_value ?? "",
    expected_result: tc.expected_result,
    related_requirement: tc.related_requirement,
    source: "initial",
  }));

  return { requirements, testCases };
}

export type LlmMatchCandidate = {
  testCaseId: string;
  targetElementDescription: string;
};

export type LlmMatchResult = {
  testCaseId: string;
  elementSelector: string | null;
  confidence: number;
};

/**
 * Asks the LLM to semantically match test cases (that fuzzy matching could
 * not confidently resolve) against the extracted DOM elements. Used by the
 * Element Matcher as a fallback, not for scoring metrics directly.
 */
export async function matchElementsWithLlm(
  candidates: LlmMatchCandidate[],
  elements: DomElement[]
): Promise<LlmMatchResult[]> {
  if (candidates.length === 0) return [];

  const system = `You are matching QA test case descriptions to concrete DOM elements on a web page. For each test case, choose the single best-matching element by its selector, or null if none plausibly correspond to it. Respond with ONLY a JSON array, no prose, no markdown fences:

[{ "testCaseId": string, "elementSelector": string | null, "confidence": number }]

confidence is your certainty in [0, 1]. Only return a non-null elementSelector if confidence >= 0.5.`;

  const user = `DOM elements (selector | category | label | type):\n${elements
    .map((e) => `${e.selector} | ${e.category} | ${e.label} | ${e.type}`)
    .join("\n")}\n\nTest cases to match (testCaseId | description):\n${candidates
    .map((c) => `${c.testCaseId} | ${c.targetElementDescription}`)
    .join("\n")}`;

  const text = await callLlm(system, user, 4096);
  return extractJson<LlmMatchResult[]>(text);
}

export type ConsistencyCheckInput = {
  testCaseId: string;
  expectedResult: string;
  targetElementDescription: string;
  domLabel: string;
};

export type ConsistencyCheckResult = {
  testCaseId: string;
  consistent: boolean;
  note?: string;
  correctedExpectedResult?: string;
};

/**
 * Checks whether a matched test case's wording semantically agrees with the
 * DOM label of the element it was matched to, and proposes a DOM-label-based
 * correction when it does not.
 */
export async function checkConsistencyWithLlm(
  pairs: ConsistencyCheckInput[]
): Promise<ConsistencyCheckResult[]> {
  if (pairs.length === 0) return [];

  const system = `You are auditing QA test cases for semantic consistency against the real DOM element they were matched to. A test case is "inconsistent" when its target_element description or expected_result talks about something that does not match what the DOM label indicates (e.g. test case says "phone number" but the DOM label is "Postal code"). For inconsistent cases, propose a corrected expected_result that reflects the true DOM label while preserving the original testing intent. Respond with ONLY a JSON array, no prose, no markdown fences:

[{ "testCaseId": string, "consistent": boolean, "note"?: string, "correctedExpectedResult"?: string }]

"note" and "correctedExpectedResult" must be written in Korean (한국어).`;

  const user = pairs
    .map(
      (p) =>
        `testCaseId: ${p.testCaseId}\ntest case target: ${p.targetElementDescription}\ntest case expected_result: ${p.expectedResult}\nactual DOM label: ${p.domLabel}\n---`
    )
    .join("\n");

  const text = await callLlm(system, user, 4096);
  return extractJson<ConsistencyCheckResult[]>(text);
}
