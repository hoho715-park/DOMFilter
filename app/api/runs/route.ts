import { NextRequest, NextResponse } from "next/server";
import { runPipeline, type PipelineEvent } from "@/lib/pipeline";
import { prisma } from "@/lib/prisma";
import { DEFAULT_FILTER_CONFIG, type RunSummary } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body.targetUrl !== "string" || typeof body.srsText !== "string") {
    return NextResponse.json(
      { error: "요청 본문은 { targetUrl: string, srsText: string, filterConfig?: FilterConfig } 형식이어야 합니다." },
      { status: 400 }
    );
  }

  const filterConfig = body.filterConfig ?? DEFAULT_FILTER_CONFIG;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: PipelineEvent) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      try {
        await runPipeline({ targetUrl: body.targetUrl, srsText: body.srsText, filterConfig }, emit);
      } catch (err) {
        emit({
          type: "error",
          message: err instanceof Error ? err.message : String(err),
          stage: "metrics",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(50, Math.max(1, Number.parseInt(searchParams.get("pageSize") ?? "20", 10) || 20));

  const [total, runs] = await Promise.all([
    prisma.run.count(),
    prisma.run.findMany({
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        createdAt: true,
        targetUrl: true,
        llmModel: true,
        metricsInitial: true,
        metricsRefined: true,
      },
    }),
  ]);

  const items: RunSummary[] = runs.map((r) => ({
    id: r.id,
    createdAt: r.createdAt.toISOString(),
    targetUrl: r.targetUrl,
    llmModel: r.llmModel,
    tqsInitial: (JSON.parse(r.metricsInitial) as { tqs: number }).tqs,
    tqsRefined: (JSON.parse(r.metricsRefined) as { tqs: number }).tqs,
  }));

  return NextResponse.json({ items, total, page, pageSize });
}
