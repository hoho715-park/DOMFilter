"use client";

import type { PipelineStageId, PipelineStageStatus } from "@/lib/types";

const STAGES: { id: PipelineStageId; label: string }[] = [
  { id: "srs_input", label: "SRS 입력" },
  { id: "llm_generate", label: "LLM 생성" },
  { id: "dom_extract", label: "DOM 추출" },
  { id: "dom_filter", label: "DOM Filter 실행" },
  { id: "metrics", label: "지표 계산" },
];

function statusClasses(status: PipelineStageStatus): string {
  switch (status) {
    case "done":
      return "border-accent-teal bg-accent-teal/10 text-accent-teal";
    case "running":
      return "border-accent-amber bg-accent-amber/10 text-accent-amber animate-pulse";
    case "error":
      return "border-accent-coral bg-accent-coral/10 text-accent-coral";
    default:
      return "border-base-border bg-base-panel text-base-muted";
  }
}

export function PipelineRail({
  statuses,
}: {
  statuses: Record<PipelineStageId, PipelineStageStatus>;
}) {
  return (
    <div className="flex items-stretch gap-2 overflow-x-auto scrollbar-thin pb-2">
      {STAGES.map((stage, i) => (
        <div key={stage.id} className="flex items-center gap-2 shrink-0">
          <div
            className={`rounded-md border px-4 py-3 font-mono text-xs whitespace-nowrap transition-colors ${statusClasses(
              statuses[stage.id]
            )}`}
          >
            <div className="text-[10px] uppercase tracking-wider opacity-70">
              {i + 1}단계
            </div>
            <div className="font-semibold">{stage.label}</div>
          </div>
          {i < STAGES.length - 1 && <div className="text-base-border">→</div>}
        </div>
      ))}
    </div>
  );
}
