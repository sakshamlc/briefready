import { NextResponse } from "next/server";
import { analyseWithGeminiOrFallback } from "@/lib/gemini";
import { AnalyseRequestSchema } from "@/lib/schema";

export const runtime = "nodejs";
export const maxDuration = 30;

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

  const payload = await analyseWithGeminiOrFallback(parsed.data.text);
  return NextResponse.json(payload);
}
