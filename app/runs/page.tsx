"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RunTrendChart } from "@/components/RunTrendChart";
import type { RunSummary } from "@/lib/types";

export default function RunsPage() {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/runs?pageSize=50");
      if (!res.ok) throw new Error(`Failed to load runs (status ${res.status})`);
      const data = await res.json();
      setRuns(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleDelete(id: string) {
    if (!confirm("이 실행 기록을 삭제할까요?")) return;
    await fetch(`/api/runs/${id}`, { method: "DELETE" });
    setRuns((prev) => prev.filter((r) => r.id !== id));
  }

  return (
    <div className="space-y-8">
      <h1 className="font-mono text-2xl font-semibold">실행 기록</h1>

      {error && (
        <div className="rounded-md border border-accent-coral/50 bg-accent-coral/10 p-3 text-sm text-accent-coral">
          {error}
        </div>
      )}

      {!loading && runs.length > 0 && (
        <div className="rounded-lg border border-base-border bg-base-panel p-5">
          <h2 className="font-mono text-sm font-semibold text-base-muted mb-3">TQS 추이</h2>
          <RunTrendChart runs={runs} />
        </div>
      )}

      <div className="rounded-lg border border-base-border bg-base-panel divide-y divide-base-border">
        {loading && <div className="p-5 text-base-muted text-sm">불러오는 중...</div>}
        {!loading && runs.length === 0 && (
          <div className="p-5 text-base-muted text-sm">아직 실행 기록이 없습니다.</div>
        )}
        {runs.map((run) => (
          <div key={run.id} className="flex items-center justify-between gap-4 p-4">
            <Link href={`/runs/${run.id}`} className="min-w-0 flex-1 group">
              <div className="font-mono text-sm truncate group-hover:text-accent-teal transition-colors">
                {run.targetUrl}
              </div>
              <div className="mt-1 text-xs text-base-muted">
                {new Date(run.createdAt).toLocaleString()} · {run.llmModel}
              </div>
            </Link>
            <div className="flex items-center gap-4 shrink-0 font-mono text-sm">
              <div className="text-right">
                <div className="text-accent-amber">{(run.tqsInitial * 100).toFixed(1)}</div>
                <div className="text-[10px] text-base-muted">initial</div>
              </div>
              <div className="text-base-muted">→</div>
              <div className="text-right">
                <div className="text-accent-teal">{(run.tqsRefined * 100).toFixed(1)}</div>
                <div className="text-[10px] text-base-muted">refined</div>
              </div>
              <button
                onClick={() => handleDelete(run.id)}
                className="ml-2 rounded border border-base-border px-2 py-1 text-xs text-base-muted hover:border-accent-coral hover:text-accent-coral transition-colors"
              >
                삭제
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
