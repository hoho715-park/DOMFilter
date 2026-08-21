import type { DomElement, DomElementAttrs, ElementCategory } from "./types";

const TESTABLE_SELECTOR = "input, textarea, select, button, a[href]";
const MAX_ELEMENTS_FOR_LLM = 50;

/**
 * Classifies a raw (tag, type) pair into the DOM Filter's element taxonomy.
 * Pure function — mirrors the rules in CLAUDE.md section 2.2.
 */
export function classifyElement(tag: string, type: string): ElementCategory {
  const t = tag.toLowerCase();
  const ty = (type || "").toLowerCase();

  if (t === "a") return "Link";
  if (t === "select") return "Select";
  if (t === "textarea") return "Textarea";
  if (t === "button") return "Button";
  if (t === "input") {
    if (ty === "submit" || ty === "button") return "Button";
    if (ty === "checkbox") return "Checkbox";
    if (ty === "radio") return "Radio";
    if (ty === "file") return "FileUpload";
    return "Input";
  }
  return "Input";
}

export type LabelInput = {
  labelForText?: string | null;
  ariaLabel?: string | null;
  ariaLabelledbyText?: string | null;
  placeholder?: string | null;
  textContent?: string | null;
  name?: string | null;
  value?: string | null;
  href?: string | null;
  id?: string | null;
};

/**
 * Derives a human-readable label for an element from the usual DOM signal
 * sources, in priority order. Pure function — the raw signal strings are
 * gathered from the browser context, then combined here.
 */
export function deriveLabel(input: LabelInput): string {
  const candidates = [
    input.labelForText,
    input.ariaLabel,
    input.ariaLabelledbyText,
    input.placeholder,
    input.textContent,
    input.value,
    input.name,
    input.href,
    input.id,
  ];
  for (const c of candidates) {
    const trimmed = c?.trim();
    if (trimmed) return trimmed;
  }
  return "(unlabeled)";
}

export type RawAttrs = {
  required: boolean;
  maxlength: string | null;
  pattern: string | null;
  min: string | null;
  max: string | null;
  disabled: boolean;
  readonly: boolean;
};

export type HiddenSignals = {
  hiddenAttr: boolean;
  ariaHidden: boolean;
  displayNone: boolean;
  visibilityHidden: boolean;
  offsetParentNull: boolean;
};

/** Parses raw attribute strings into typed values. Pure function. */
export function parseAttrs(raw: RawAttrs, hiddenSignals: HiddenSignals): DomElementAttrs {
  const maxlengthNum = raw.maxlength !== null ? Number.parseInt(raw.maxlength, 10) : NaN;
  return {
    required: raw.required,
    maxlength: Number.isFinite(maxlengthNum) ? maxlengthNum : null,
    pattern: raw.pattern || null,
    min: raw.min || null,
    max: raw.max || null,
    disabled: raw.disabled,
    readonly: raw.readonly,
    hidden: computeHidden(hiddenSignals),
  };
}

/** Combines visibility signals into a single hidden flag. Pure function. */
export function computeHidden(signals: HiddenSignals): boolean {
  return (
    signals.hiddenAttr ||
    signals.ariaHidden ||
    signals.displayNone ||
    signals.visibilityHidden ||
    signals.offsetParentNull
  );
}

/**
 * Orders elements so non-Link elements (generally higher signal for
 * requirement-driven test cases) come first, and truncates to `limit`.
 * The full, untruncated list should still be used as the denominator for
 * metric calculations — only this prioritized+truncated slice is sent to the LLM.
 */
export function prioritizeElements(
  elements: DomElement[],
  limit: number = MAX_ELEMENTS_FOR_LLM
): DomElement[] {
  if (elements.length <= limit) return elements;
  const nonLink = elements.filter((e) => e.category !== "Link");
  const link = elements.filter((e) => e.category === "Link");
  return [...nonLink, ...link].slice(0, limit);
}

export type ExtractionResult = {
  elements: DomElement[];
  elementsForLlm: DomElement[];
  rawHtml: string;
};

/**
 * Raw per-element data collected inside the browser context. Deliberately
 * dumb (no classification/derivation logic) so all interpretation happens in
 * pure, unit-testable Node-side functions above.
 */
type BrowserElementRecord = {
  selector: string;
  tag: string;
  type: string;
  labelForText: string | null;
  ariaLabel: string | null;
  ariaLabelledbyText: string | null;
  placeholder: string | null;
  textContent: string | null;
  name: string | null;
  value: string | null;
  href: string | null;
  id: string | null;
  required: boolean;
  maxlength: string | null;
  pattern: string | null;
  min: string | null;
  max: string | null;
  disabled: boolean;
  readonly: boolean;
  hiddenAttr: boolean;
  ariaHidden: boolean;
  displayNone: boolean;
  visibilityHidden: boolean;
  offsetParentNull: boolean;
};

/**
 * Loads `url` in headless Chromium via Playwright, waits for the network to
 * go idle (SPA-friendly), and extracts every testable element
 * (input, textarea, select, button, a[href]). Server-only: must never be
 * imported from client components.
 */
export async function extractDomElements(url: string): Promise<ExtractionResult> {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      userAgent:
        "Mozilla/5.0 (compatible; DOMFilterBot/1.0; +https://github.com/) DOM-Filter-Research-Tool",
    });
    const page = await context.newPage();

    let response;
    try {
      response = await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
    } catch (err) {
      throw new Error(
        `Failed to load ${url}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
    if (!response || !response.ok()) {
      throw new Error(
        `Failed to load ${url}: server responded with status ${response?.status() ?? "unknown"}`
      );
    }

    const rawHtml = await page.content();

    const records: BrowserElementRecord[] = await page.evaluate((selector) => {
      const buildSelector = (el: Element): string => {
        if (el.id) return `#${CSS.escape(el.id)}`;
        const path: string[] = [];
        let node: Element | null = el;
        while (node && node.nodeType === Node.ELEMENT_NODE && node !== document.body) {
          let selectorPart = node.tagName.toLowerCase();
          const parent: Element | null = node.parentElement;
          if (parent) {
            const siblings = Array.from(parent.children).filter(
              (c) => c.tagName === node!.tagName
            );
            if (siblings.length > 1) {
              const idx = siblings.indexOf(node) + 1;
              selectorPart += `:nth-of-type(${idx})`;
            }
          }
          path.unshift(selectorPart);
          node = parent;
        }
        return path.join(" > ");
      };

      const textOf = (el: Element): string => {
        return (el.textContent || "").trim().slice(0, 200);
      };

      const els = Array.from(document.querySelectorAll(selector));
      return els.map((el) => {
        const tag = el.tagName.toLowerCase();
        const type = (el.getAttribute("type") || "").toLowerCase();

        let labelForText: string | null = null;
        const id = el.getAttribute("id");
        if (id) {
          const labelEl = document.querySelector(`label[for="${CSS.escape(id)}"]`);
          if (labelEl) labelForText = textOf(labelEl);
        }
        if (!labelForText) {
          const closestLabel = el.closest("label");
          if (closestLabel) labelForText = textOf(closestLabel);
        }

        const ariaLabelledby = el.getAttribute("aria-labelledby");
        let ariaLabelledbyText: string | null = null;
        if (ariaLabelledby) {
          const refEl = document.getElementById(ariaLabelledby);
          if (refEl) ariaLabelledbyText = textOf(refEl);
        }

        const style = window.getComputedStyle(el);
        const htmlEl = el as HTMLElement;

        return {
          selector: buildSelector(el),
          tag,
          type,
          labelForText,
          ariaLabel: el.getAttribute("aria-label"),
          ariaLabelledbyText,
          placeholder: el.getAttribute("placeholder"),
          textContent: textOf(el) || null,
          name: el.getAttribute("name"),
          value: el.getAttribute("value"),
          href: el.getAttribute("href"),
          id,
          required: el.hasAttribute("required"),
          maxlength: el.getAttribute("maxlength"),
          pattern: el.getAttribute("pattern"),
          min: el.getAttribute("min"),
          max: el.getAttribute("max"),
          disabled: el.hasAttribute("disabled"),
          readonly: el.hasAttribute("readonly"),
          hiddenAttr: el.hasAttribute("hidden"),
          ariaHidden: el.getAttribute("aria-hidden") === "true",
          displayNone: style.display === "none",
          visibilityHidden: style.visibility === "hidden",
          offsetParentNull: htmlEl.offsetParent === null && style.position !== "fixed",
        };
      });
    }, TESTABLE_SELECTOR);

    const elements: DomElement[] = records.map((r) => ({
      selector: r.selector,
      tag: r.tag,
      type: r.type || r.tag,
      category: classifyElement(r.tag, r.type),
      label: deriveLabel(r),
      attrs: parseAttrs(
        {
          required: r.required,
          maxlength: r.maxlength,
          pattern: r.pattern,
          min: r.min,
          max: r.max,
          disabled: r.disabled,
          readonly: r.readonly,
        },
        {
          hiddenAttr: r.hiddenAttr,
          ariaHidden: r.ariaHidden,
          displayNone: r.displayNone,
          visibilityHidden: r.visibilityHidden,
          offsetParentNull: r.offsetParentNull,
        }
      ),
    }));

    return {
      elements,
      elementsForLlm: prioritizeElements(elements),
      rawHtml,
    };
  } finally {
    await browser.close();
  }
}
