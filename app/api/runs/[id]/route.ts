import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { RunDetail } from "@/lib/types";

export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  const run = await prisma.run.findUnique({ where: { id: params.id } });
  if (!run) {
    return NextResponse.json({ error: "실행 기록을 찾을 수 없습니다." }, { status: 404 });
  }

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

  return NextResponse.json(detail);
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  const run = await prisma.run.findUnique({ where: { id: params.id } });
  if (!run) {
    return NextResponse.json({ error: "실행 기록을 찾을 수 없습니다." }, { status: 404 });
  }
  await prisma.run.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
