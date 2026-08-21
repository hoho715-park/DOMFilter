"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Metrics } from "@/lib/types";

const METRIC_LABELS: Record<keyof Omit<Metrics, "tqs">, string> = {
  requirementCoverage: "요구사항",
  domCoverage: "DOM",
  uiCoverage: "UI",
  validationCoverage: "검증",
  edgeCaseCoverage: "엣지케이스",
  navigationCoverage: "내비게이션",
  semanticConsistency: "일관성",
};

export function MetricsBarChart({
  metricsInitial,
  metricsRefined,
}: {
  metricsInitial: Metrics;
  metricsRefined: Metrics;
}) {
  const data = (Object.keys(METRIC_LABELS) as (keyof typeof METRIC_LABELS)[]).map((key) => ({
    name: METRIC_LABELS[key],
    초기: Number((metricsInitial[key] * 100).toFixed(1)),
    정제: Number((metricsRefined[key] * 100).toFixed(1)),
  }));

  return (
    <div className="h-80 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#232B36" />
          <XAxis dataKey="name" tick={{ fill: "#8B97A8", fontSize: 11 }} interval={0} />
          <YAxis tick={{ fill: "#8B97A8", fontSize: 11 }} unit="%" domain={[0, 100]} />
          <Tooltip
            contentStyle={{
              background: "#11161D",
              border: "1px solid #232B36",
              borderRadius: 6,
              fontSize: 12,
            }}
            labelStyle={{ color: "#E6EAF0" }}
          />
          <Legend wrapperStyle={{ fontSize: 12, color: "#8B97A8" }} />
          <Bar dataKey="초기" fill="#F5A623" radius={[3, 3, 0, 0]} />
          <Bar dataKey="정제" fill="#2DD4BF" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
