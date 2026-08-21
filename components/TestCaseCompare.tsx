import type { TestCase, TestCaseSource } from "@/lib/types";

const SOURCE_STYLES: Record<TestCaseSource, string> = {
  initial: "bg-base-border/60 text-base-muted",
  gap: "bg-accent-amber/15 text-accent-amber",
  validation: "bg-accent-violet/15 text-accent-violet",
  edge_case: "bg-accent-violet/15 text-accent-violet",
};

const SOURCE_LABELS: Record<TestCaseSource, string> = {
  initial: "초기",
  gap: "보완",
  validation: "검증",
  edge_case: "엣지케이스",
};

function TestCaseCard({ tc }: { tc: TestCase }) {
  return (
    <div
      className={`rounded-md border p-3 text-sm ${
        tc.corrected ? "border-accent-coral/50 bg-accent-coral/5" : "border-base-border bg-base-panel"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-base-muted">{tc.id}</span>
        <span
          className={`rounded px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${SOURCE_STYLES[tc.source]}`}
        >
          {SOURCE_LABELS[tc.source]}
        </span>
      </div>
      <div className="mt-2 font-medium">{tc.target_element}</div>
      <div className="mt-1 text-base-muted">{tc.action}</div>
      {tc.input_value && (
        <div className="mt-1 font-mono text-xs text-base-muted">input: {tc.input_value}</div>
      )}
      <div className="mt-1">{tc.expected_result}</div>
      {tc.corrected && tc.original_expected_result && (
        <div className="mt-2 border-t border-accent-coral/30 pt-2 text-xs">
          <span className="font-mono uppercase tracking-wide text-accent-coral">
            Consistency Checker 정정됨
          </span>
          <div className="mt-1 text-base-muted line-through">{tc.original_expected_result}</div>
        </div>
      )}
      {tc.matched_selector && (
        <div className="mt-2 font-mono text-[10px] text-base-muted/70">
          → {tc.matched_selector} ({tc.match_method}, 신뢰도 {tc.match_confidence?.toFixed(2)})
        </div>
      )}
    </div>
  );
}

export function TestCaseCompare({
  initialTestCases,
  refinedTestCases,
}: {
  initialTestCases: TestCase[];
  refinedTestCases: TestCase[];
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div>
        <h3 className="font-mono text-sm font-semibold text-base-muted mb-3">
          초기 Test Case ({initialTestCases.length})
        </h3>
        <div className="space-y-2 max-h-[600px] overflow-y-auto scrollbar-thin pr-1">
          {initialTestCases.map((tc) => (
            <TestCaseCard key={tc.id} tc={tc} />
          ))}
        </div>
      </div>
      <div>
        <h3 className="font-mono text-sm font-semibold text-base-muted mb-3">
          정제된 Test Case ({refinedTestCases.length})
        </h3>
        <div className="space-y-2 max-h-[600px] overflow-y-auto scrollbar-thin pr-1">
          {refinedTestCases.map((tc) => (
            <TestCaseCard key={tc.id} tc={tc} />
          ))}
        </div>
      </div>
    </div>
  );
}
