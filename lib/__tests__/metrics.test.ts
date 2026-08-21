import { describe, expect, it } from "vitest";
import {
  computeAllMetrics,
  domCoverage,
  edgeCaseCoverage,
  hasValidationAttrs,
  isEdgeCaseElement,
  navigationCoverage,
  requirementCoverage,
  semanticConsistency,
  uiCoverage,
  validationCoverage,
} from "../metrics";
import type { DomElement, DomElementAttrs, MatchResult, Requirement, TestCase } from "../types";

type ElOverrides = Omit<Partial<DomElement>, "attrs"> & { attrs?: Partial<DomElementAttrs> };

function el(overrides: ElOverrides = {}): DomElement {
  const { attrs, ...rest } = overrides;
  return {
    selector: "#el",
    tag: "input",
    type: "text",
    category: "Input",
    label: "field",
    ...rest,
    attrs: {
      required: false,
      maxlength: null,
      pattern: null,
      min: null,
      max: null,
      disabled: false,
      readonly: false,
      hidden: false,
      ...attrs,
    },
  };
}

function tc(overrides: Partial<TestCase> = {}): TestCase {
  return {
    id: "TC-1",
    target_element: "field",
    action: "fill",
    input_value: "x",
    expected_result: "ok",
    related_requirement: "REQ-1",
    source: "initial",
    ...overrides,
  };
}

function match(overrides: Partial<MatchResult> = {}): MatchResult {
  return {
    testCaseId: "TC-1",
    elementSelector: "#el",
    confidence: 0.9,
    method: "fuzzy",
    consistent: true,
    ...overrides,
  };
}

describe("hasValidationAttrs", () => {
  it("is true when any validation attribute is present", () => {
    expect(hasValidationAttrs(el({ attrs: { required: true } }))).toBe(true);
    expect(hasValidationAttrs(el({ attrs: { maxlength: 10 } }))).toBe(true);
    expect(hasValidationAttrs(el({ attrs: { pattern: ".*" } }))).toBe(true);
    expect(hasValidationAttrs(el({ attrs: { min: "0" } }))).toBe(true);
    expect(hasValidationAttrs(el({ attrs: { max: "10" } }))).toBe(true);
    expect(hasValidationAttrs(el({ type: "email" }))).toBe(true);
  });

  it("is false when no validation attributes are present", () => {
    expect(hasValidationAttrs(el())).toBe(false);
  });
});

describe("isEdgeCaseElement", () => {
  it("is true for hidden, disabled, or readonly elements", () => {
    expect(isEdgeCaseElement(el({ attrs: { hidden: true } }))).toBe(true);
    expect(isEdgeCaseElement(el({ attrs: { disabled: true } }))).toBe(true);
    expect(isEdgeCaseElement(el({ attrs: { readonly: true } }))).toBe(true);
  });

  it("is false for a plain visible/enabled element", () => {
    expect(isEdgeCaseElement(el())).toBe(false);
  });
});

describe("requirementCoverage", () => {
  const requirements: Requirement[] = [
    { id: "REQ-1", text: "a" },
    { id: "REQ-2", text: "b" },
  ];

  it("counts distinct related_requirement values against total requirements", () => {
    const testCases = [tc({ related_requirement: "REQ-1" }), tc({ id: "TC-2", related_requirement: "REQ-1" })];
    expect(requirementCoverage(testCases, requirements)).toBeCloseTo(0.5);
  });

  it("returns 1 when there are no requirements to divide by", () => {
    expect(requirementCoverage([], [])).toBe(1);
  });

  it("ignores empty related_requirement strings", () => {
    const testCases = [tc({ related_requirement: "" }), tc({ id: "TC-2", related_requirement: "REQ-2" })];
    expect(requirementCoverage(testCases, requirements)).toBeCloseTo(0.5);
  });
});

describe("domCoverage", () => {
  it("computes covered / total across all elements", () => {
    const elements = [el({ selector: "#a" }), el({ selector: "#b" }), el({ selector: "#c" })];
    const matches = [match({ elementSelector: "#a" })];
    expect(domCoverage(elements, matches)).toBeCloseTo(1 / 3);
  });

  it("returns 1 when there are no elements", () => {
    expect(domCoverage([], [])).toBe(1);
  });
});

describe("uiCoverage", () => {
  it("averages per-category coverage ratios rather than a flat element ratio", () => {
    const elements = [
      el({ selector: "#i1", category: "Input" }),
      el({ selector: "#i2", category: "Input" }),
      el({ selector: "#l1", category: "Link" }),
    ];
    // Input: 1/2 covered, Link: 1/1 covered -> average = (0.5 + 1) / 2 = 0.75
    const matches = [match({ elementSelector: "#i1" }), match({ elementSelector: "#l1", testCaseId: "TC-2" })];
    expect(uiCoverage(elements, matches)).toBeCloseTo(0.75);
  });
});

describe("validationCoverage", () => {
  it("only counts elements with validation attributes", () => {
    const elements = [
      el({ selector: "#req", attrs: { required: true } }),
      el({ selector: "#plain" }),
    ];
    const matches = [match({ elementSelector: "#req" })];
    expect(validationCoverage(elements, matches)).toBe(1);
  });
});

describe("edgeCaseCoverage", () => {
  it("only counts hidden/disabled/readonly elements", () => {
    const elements = [el({ selector: "#hidden", attrs: { hidden: true } }), el({ selector: "#plain" })];
    expect(edgeCaseCoverage(elements, [])).toBe(0);
    expect(edgeCaseCoverage(elements, [match({ elementSelector: "#hidden" })])).toBe(1);
  });
});

describe("navigationCoverage", () => {
  it("only counts Link elements", () => {
    const elements = [el({ selector: "#l1", category: "Link" }), el({ selector: "#i1", category: "Input" })];
    expect(navigationCoverage(elements, [])).toBe(0);
    expect(navigationCoverage(elements, [match({ elementSelector: "#l1" })])).toBe(1);
  });
});

describe("semanticConsistency", () => {
  it("computes consistent / total matches", () => {
    const matches = [match({ consistent: true }), match({ testCaseId: "TC-2", consistent: false })];
    expect(semanticConsistency(matches)).toBe(0.5);
  });

  it("returns 1 when there are no matches", () => {
    expect(semanticConsistency([])).toBe(1);
  });
});

describe("computeAllMetrics", () => {
  it("produces a tqs equal to the simple average of the 7 metrics by default", () => {
    const elements = [el({ selector: "#a" })];
    const requirements: Requirement[] = [{ id: "REQ-1", text: "a" }];
    const testCases = [tc()];
    const matches = [match()];

    const metrics = computeAllMetrics(testCases, elements, requirements, matches);
    const { tqs, ...rest } = metrics;
    const values = Object.values(rest);
    const expectedAvg = values.reduce((s, v) => s + v, 0) / values.length;
    expect(tqs).toBeCloseTo(expectedAvg);
  });
});
