"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { RunSummary } from "@/lib/types";

export function RunTrendChart({ runs }: { runs: RunSummary[] }) {
  const data = [...runs]
    .reverse()
    .map((r) => ({
      name: new Date(r.createdAt).toLocaleDateString("ko-KR", { month: "short", day: "numeric" }),
      초기: Number((r.tqsInitial * 100).toFixed(1)),
      정제: Number((r.tqsRefined * 100).toFixed(1)),
    }));

  if (data.length === 0) return null;

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#232B36" />
          <XAxis dataKey="name" tick={{ fill: "#8B97A8", fontSize: 11 }} />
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
          <Line type="monotone" dataKey="초기" stroke="#F5A623" strokeWidth={2} dot={{ r: 3 }} />
          <Line type="monotone" dataKey="정제" stroke="#2DD4BF" strokeWidth={2} dot={{ r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
