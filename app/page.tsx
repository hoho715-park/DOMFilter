"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PipelineRail } from "@/components/PipelineRail";
import { LogStream } from "@/components/LogStream";
import { ResultsView } from "@/components/ResultsView";
import { SAMPLE_SRS, SAMPLE_URL } from "@/lib/sampleData";
import type { PipelineStageId, PipelineStageStatus, RunDetail } from "@/lib/types";

type PipelineEvent =
  | { type: "stage"; stage: PipelineStageId; status: PipelineStageStatus }
  | { type: "log"; message: string }
  | { type: "done"; run: RunDetail }
  | { type: "error"; message: string; stage: PipelineStageId };

const INITIAL_STATUSES: Record<PipelineStageId, PipelineStageStatus> = {
  srs_input: "pending",
  llm_generate: "pending",
  dom_extract: "pending",
  dom_filter: "pending",
  metrics: "pending",
};

export default function HomePage() {
  const router = useRouter();
  const [targetUrl, setTargetUrl] = useState("");
  const [srsText, setSrsText] = useState("");
  const [running, setRunning] = useState(false);
  const [statuses, setStatuses] =
    useState<Record<PipelineStageId, PipelineStageStatus>>(INITIAL_STATUSES);
  const [logs, setLogs] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RunDetail | null>(null);

  function fillSample() {
    setSrsText(SAMPLE_SRS);
    setTargetUrl(`${window.location.origin}${SAMPLE_URL}`);
  }

  async function runPipeline() {
    setRunning(true);
    setError(null);
    setResult(null);
    setLogs([]);
    setStatuses(INITIAL_STATUSES);

    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUrl, srsText }),
      });

      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({ error: "Unknown error" }));
        throw new Error(body.error ?? `Request failed with status ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";

        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith("data:")) continue;
          const event: PipelineEvent = JSON.parse(line.slice(5).trim());

          if (event.type === "stage") {
            setStatuses((prev) => ({ ...prev, [event.stage]: event.status }));
          } else if (event.type === "log") {
            setLogs((prev) => [...prev, event.message]);
          } else if (event.type === "error") {
            setStatuses((prev) => ({ ...prev, [event.stage]: "error" }));
            setError(event.message);
          } else if (event.type === "done") {
            setResult(event.run);
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }

  const canRun = targetUrl.trim().length > 0 && srsText.trim().length > 0 && !running;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-mono text-2xl font-semibold">DOM 정보 기반 Test Case 품질 향상</h1>
        <p className="mt-2 text-base-muted max-w-2xl">
          SRS와 대상 웹페이지 URL을 입력하면, LLM이 생성한 초기 Test Case를 실제 DOM 구조와
          대조해 커버리지 누락을 채우고 표현 불일치를 정정한 뒤 7개 지표로 품질을 비교합니다.
        </p>
      </div>

      <div className="rounded-lg border border-base-border bg-base-panel p-5 space-y-4">
        <div>
          <label className="font-mono text-xs uppercase tracking-wider text-base-muted">
            대상 URL
          </label>
          <input
            type="url"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            placeholder="https://example.com/signup"
            className="mt-1 w-full rounded-md border border-base-border bg-black/30 px-3 py-2 font-mono text-sm outline-none focus:border-accent-teal"
          />
        </div>
        <div>
          <label className="font-mono text-xs uppercase tracking-wider text-base-muted">
            SRS (요구사항 명세)
          </label>
          <textarea
            value={srsText}
            onChange={(e) => setSrsText(e.target.value)}
            rows={8}
            placeholder="1. 시스템은 ...해야 한다"
            className="mt-1 w-full rounded-md border border-base-border bg-black/30 px-3 py-2 text-sm outline-none focus:border-accent-teal"
          />
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={fillSample}
            disabled={running}
            className="rounded border border-base-border px-3 py-1.5 font-mono text-xs text-base-muted hover:border-accent-teal hover:text-accent-teal transition-colors disabled:opacity-50"
          >
            샘플 데이터 채우기
          </button>
          <button
            onClick={runPipeline}
            disabled={!canRun}
            className="ml-auto rounded bg-accent-teal px-4 py-2 font-mono text-sm font-semibold text-base-bg hover:bg-accent-teal/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {running ? "실행 중..." : "파이프라인 실행"}
          </button>
        </div>
      </div>

      {(running || logs.length > 0 || error) && (
        <div className="rounded-lg border border-base-border bg-base-panel p-5">
          <PipelineRail statuses={statuses} />
          <LogStream logs={logs} />
          {error && (
            <div className="mt-4 rounded-md border border-accent-coral/50 bg-accent-coral/10 p-3 text-sm text-accent-coral">
              {error}
            </div>
          )}
        </div>
      )}

      {result && (
        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-mono text-lg font-semibold">결과</h2>
            <button
              onClick={() => router.push(`/runs/${result.id}`)}
              className="font-mono text-xs text-base-muted hover:text-accent-teal transition-colors"
            >
              영구 링크 보기 →
            </button>
          </div>
          <ResultsView run={result} />
        </div>
      )}
    </div>
  );
}
