import { NextResponse } from "next/server";
import { runFallbackAnalysis } from "@/lib/fallback";
import { AnalyseRequestSchema } from "@/lib/schema";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = AnalyseRequestSchema.safeParse(body);
  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ??
      "Request must be between 20 and 10,000 characters.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const result = runFallbackAnalysis(parsed.data.text);

  return NextResponse.json({
    source: "fallback" as const,
    result,
    fallback_reason:
      "Rule-based analyser active (AI extraction is added in Phase 4). No items are auto-confirmed.",
  });
}
