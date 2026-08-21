"use client";

import { useEffect, useRef } from "react";

export function LogStream({ logs }: { logs: string[] }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    containerRef.current?.scrollTo({ top: containerRef.current.scrollHeight });
  }, [logs]);

  if (logs.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className="mt-4 h-56 overflow-y-auto scrollbar-thin rounded-md border border-base-border bg-black/40 p-3 font-mono text-xs leading-relaxed text-base-muted"
    >
      {logs.map((line, i) => (
        <div key={i} className="whitespace-pre-wrap">
          <span className="text-accent-teal/70">[{String(i + 1).padStart(3, "0")}]</span> {line}
        </div>
      ))}
    </div>
  );
}
