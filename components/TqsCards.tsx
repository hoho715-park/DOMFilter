import type { Metrics } from "@/lib/types";

export function TqsCards({
  metricsInitial,
  metricsRefined,
}: {
  metricsInitial: Metrics;
  metricsRefined: Metrics;
}) {
  const delta = metricsRefined.tqs - metricsInitial.tqs;
  const deltaPositive = delta >= 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div className="rounded-lg border border-base-border bg-base-panel p-5">
        <div className="font-mono text-xs uppercase tracking-wider text-base-muted">
          TQS · 초기
        </div>
        <div className="mt-2 font-mono text-4xl font-semibold text-accent-amber">
          {(metricsInitial.tqs * 100).toFixed(1)}
        </div>
      </div>
      <div className="rounded-lg border border-base-border bg-base-panel p-5">
        <div className="font-mono text-xs uppercase tracking-wider text-base-muted">
          TQS · 정제
        </div>
        <div className="mt-2 font-mono text-4xl font-semibold text-accent-teal">
          {(metricsRefined.tqs * 100).toFixed(1)}
        </div>
      </div>
      <div className="rounded-lg border border-base-border bg-base-panel p-5">
        <div className="font-mono text-xs uppercase tracking-wider text-base-muted">
          변화량
        </div>
        <div
          className={`mt-2 font-mono text-4xl font-semibold ${
            deltaPositive ? "text-accent-teal" : "text-accent-coral"
          }`}
        >
          {deltaPositive ? "+" : ""}
          {(delta * 100).toFixed(1)}
        </div>
      </div>
    </div>
  );
}
