import { describe, expect, it } from "vitest";
import { fuzzyMatchScore, jaccardSimilarity, levenshteinSimilarity } from "../similarity";

describe("jaccardSimilarity", () => {
  it("is 1 for identical strings", () => {
    expect(jaccardSimilarity("Email address", "Email address")).toBe(1);
  });

  it("is higher for overlapping tokens than unrelated strings", () => {
    const related = jaccardSimilarity("Email address input", "email");
    const unrelated = jaccardSimilarity("Email address input", "submit button");
    expect(related).toBeGreaterThan(unrelated);
  });
});

describe("levenshteinSimilarity", () => {
  it("is 1 for identical strings", () => {
    expect(levenshteinSimilarity("password", "password")).toBe(1);
  });

  it("is 0 for completely different strings of equal length", () => {
    expect(levenshteinSimilarity("aaaa", "bbbb")).toBe(0);
  });
});

describe("fuzzyMatchScore", () => {
  it("takes the better of jaccard and levenshtein", () => {
    expect(fuzzyMatchScore("email", "email")).toBe(1);
  });
});
