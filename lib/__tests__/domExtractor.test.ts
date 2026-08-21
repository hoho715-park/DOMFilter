import { describe, expect, it } from "vitest";
import {
  classifyElement,
  computeHidden,
  deriveLabel,
  parseAttrs,
  prioritizeElements,
} from "../domExtractor";
import type { DomElement } from "../types";

describe("classifyElement", () => {
  it("classifies anchors as Link", () => {
    expect(classifyElement("a", "")).toBe("Link");
  });

  it("classifies select as Select", () => {
    expect(classifyElement("select", "")).toBe("Select");
  });

  it("classifies textarea as Textarea", () => {
    expect(classifyElement("textarea", "")).toBe("Textarea");
  });

  it("classifies button tag as Button", () => {
    expect(classifyElement("button", "")).toBe("Button");
  });

  it("classifies input[type=submit] and input[type=button] as Button", () => {
    expect(classifyElement("input", "submit")).toBe("Button");
    expect(classifyElement("input", "button")).toBe("Button");
  });

  it("classifies input[type=checkbox] as Checkbox", () => {
    expect(classifyElement("input", "checkbox")).toBe("Checkbox");
  });

  it("classifies input[type=radio] as Radio", () => {
    expect(classifyElement("input", "radio")).toBe("Radio");
  });

  it("classifies input[type=file] as FileUpload", () => {
    expect(classifyElement("input", "file")).toBe("FileUpload");
  });

  it("classifies other input types as Input", () => {
    expect(classifyElement("input", "text")).toBe("Input");
    expect(classifyElement("input", "email")).toBe("Input");
    expect(classifyElement("input", "")).toBe("Input");
  });
});

describe("deriveLabel", () => {
  it("prefers label[for] text over everything else", () => {
    expect(
      deriveLabel({
        labelForText: "Email address",
        ariaLabel: "email",
        placeholder: "you@example.com",
      })
    ).toBe("Email address");
  });

  it("falls back through the priority chain", () => {
    expect(deriveLabel({ ariaLabel: "Email" })).toBe("Email");
    expect(deriveLabel({ placeholder: "you@example.com" })).toBe("you@example.com");
    expect(deriveLabel({ textContent: "Submit" })).toBe("Submit");
    expect(deriveLabel({ name: "email" })).toBe("email");
    expect(deriveLabel({ href: "/pricing" })).toBe("/pricing");
    expect(deriveLabel({ id: "email-field" })).toBe("email-field");
  });

  it("returns a placeholder string when nothing is available", () => {
    expect(deriveLabel({})).toBe("(unlabeled)");
  });

  it("ignores blank/whitespace-only candidates", () => {
    expect(deriveLabel({ labelForText: "   ", ariaLabel: "Email" })).toBe("Email");
  });
});

describe("computeHidden", () => {
  const base = {
    hiddenAttr: false,
    ariaHidden: false,
    displayNone: false,
    visibilityHidden: false,
    offsetParentNull: false,
  };

  it("is false when no signal is set", () => {
    expect(computeHidden(base)).toBe(false);
  });

  it("is true when any signal is set", () => {
    expect(computeHidden({ ...base, hiddenAttr: true })).toBe(true);
    expect(computeHidden({ ...base, ariaHidden: true })).toBe(true);
    expect(computeHidden({ ...base, displayNone: true })).toBe(true);
    expect(computeHidden({ ...base, visibilityHidden: true })).toBe(true);
    expect(computeHidden({ ...base, offsetParentNull: true })).toBe(true);
  });
});

describe("parseAttrs", () => {
  const hiddenOff = {
    hiddenAttr: false,
    ariaHidden: false,
    displayNone: false,
    visibilityHidden: false,
    offsetParentNull: false,
  };

  it("parses maxlength as a number, null when absent/invalid", () => {
    expect(
      parseAttrs(
        { required: false, maxlength: "80", pattern: null, min: null, max: null, disabled: false, readonly: false },
        hiddenOff
      ).maxlength
    ).toBe(80);
    expect(
      parseAttrs(
        { required: false, maxlength: null, pattern: null, min: null, max: null, disabled: false, readonly: false },
        hiddenOff
      ).maxlength
    ).toBeNull();
  });

  it("passes booleans through", () => {
    const attrs = parseAttrs(
      { required: true, maxlength: null, pattern: null, min: null, max: null, disabled: true, readonly: true },
      hiddenOff
    );
    expect(attrs.required).toBe(true);
    expect(attrs.disabled).toBe(true);
    expect(attrs.readonly).toBe(true);
  });
});

function makeElement(category: DomElement["category"], selector: string): DomElement {
  return {
    selector,
    tag: category === "Link" ? "a" : "input",
    type: category,
    category,
    label: selector,
    attrs: {
      required: false,
      maxlength: null,
      pattern: null,
      min: null,
      max: null,
      disabled: false,
      readonly: false,
      hidden: false,
    },
  };
}

describe("prioritizeElements", () => {
  it("returns the full list unchanged when under the limit", () => {
    const elements = [makeElement("Input", "#a"), makeElement("Link", "#b")];
    expect(prioritizeElements(elements, 50)).toEqual(elements);
  });

  it("puts non-Link elements before Link elements when truncating", () => {
    const links = Array.from({ length: 5 }, (_, i) => makeElement("Link", `#link-${i}`));
    const inputs = Array.from({ length: 3 }, (_, i) => makeElement("Input", `#input-${i}`));
    const elements = [...links, ...inputs];

    const result = prioritizeElements(elements, 4);
    expect(result).toHaveLength(4);
    expect(result.filter((e) => e.category === "Input")).toHaveLength(3);
    expect(result.filter((e) => e.category === "Link")).toHaveLength(1);
  });
});
