import { notFound } from "next/navigation";
import { ResultsView } from "@/components/ResultsView";
import { prisma } from "@/lib/prisma";
import type { RunDetail } from "@/lib/types";

export default async function RunDetailPage({ params }: { params: { id: string } }) {
  const run = await prisma.run.findUnique({ where: { id: params.id } });
  if (!run) notFound();

  const detail: RunDetail = {
    id: run.id,
    createdAt: run.createdAt.toISOString(),
    targetUrl: run.targetUrl,
    srsText: run.srsText,
    domSnapshot: run.domSnapshot,
    requirements: JSON.parse(run.requirements),
    initialTestCases: JSON.parse(run.initialTestCases),
    refinedTestCases: JSON.parse(run.refinedTestCases),
    metricsInitial: JSON.parse(run.metricsInitial),
    metricsRefined: JSON.parse(run.metricsRefined),
    llmModel: run.llmModel,
    notes: run.notes,
    filterConfig: JSON.parse(run.filterConfig),
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-mono text-xl font-semibold break-all">{detail.targetUrl}</h1>
        <p className="mt-1 text-sm text-base-muted">
          {new Date(detail.createdAt).toLocaleString()} · {detail.llmModel}
        </p>
      </div>
      <ResultsView run={detail} />
    </div>
  );
}
