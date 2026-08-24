"use client";

import { MetricsBarChart } from "./MetricsBarChart";
import { TestCaseCompare } from "./TestCaseCompare";
import { TqsCards } from "./TqsCards";
import type { RunDetail } from "@/lib/types";

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function ResultsView({ run }: { run: RunDetail }) {
  const correctedCount = run.refinedTestCases.filter((tc) => tc.corrected).length;
  const newCount = run.refinedTestCases.filter((tc) => tc.source !== "initial").length;

  return (
    <div className="space-y-8">
      <TqsCards metricsInitial={run.metricsInitial} metricsRefined={run.metricsRefined} />

      <div className="rounded-lg border border-base-border bg-base-panel p-5">
        <h2 className="font-mono text-sm font-semibold text-base-muted mb-3">지표별 Before / After</h2>
        <MetricsBarChart metricsInitial={run.metricsInitial} metricsRefined={run.metricsRefined} />
      </div>

      <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-base-muted">
        <span className="rounded bg-accent-violet/15 px-2 py-1 text-accent-violet">
          DOM Filter가 추가한 새 Test Case +{newCount}개
        </span>
        {correctedCount > 0 && (
          <span className="rounded bg-accent-coral/15 px-2 py-1 text-accent-coral">
            Consistency Checker가 정정한 항목 {correctedCount}개
          </span>
        )}
        <button
          onClick={() =>
            downloadJson(`dom-filter-run-${run.id}-initial.json`, run.initialTestCases)
          }
          className="ml-auto rounded border border-base-border px-3 py-1.5 text-base-text hover:border-accent-teal hover:text-accent-teal transition-colors"
        >
          초기 Test Case 다운로드 (JSON)
        </button>
        <button
          onClick={() =>
            downloadJson(`dom-filter-run-${run.id}-refined.json`, run.refinedTestCases)
          }
          className="rounded border border-base-border px-3 py-1.5 text-base-text hover:border-accent-teal hover:text-accent-teal transition-colors"
        >
          정제된 Test Case 다운로드 (JSON)
        </button>
      </div>

      <div>
        <h2 className="font-mono text-sm font-semibold text-base-muted mb-3">Test Case 비교</h2>
        <TestCaseCompare
          initialTestCases={run.initialTestCases}
          refinedTestCases={run.refinedTestCases}
        />
      </div>
    </div>
  );
}
