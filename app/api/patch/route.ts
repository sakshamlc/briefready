import { NextResponse } from "next/server";
import {
  classifyGeminiFailure,
  GEMINI_TIMEOUT_MS,
  generateStructuredJson,
  getGeminiConfig,
} from "@/lib/gemini";
import { processPatchProposals } from "@/lib/patch";
import {
  buildPatchUserPrompt,
  PATCH_RESPONSE_SCHEMA,
  PATCH_SYSTEM_INSTRUCTION,
} from "@/lib/prompt";
import {
  PatchRequestSchema,
  PatchResponseSchema,
  RawPatchResponseSchema,
} from "@/lib/schema";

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

  const parsed = PatchRequestSchema.safeParse(body);
  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ??
      "Invalid reply patch request payload.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const { replyText, currentBrief, checklist } = parsed.data;
  const { apiKey } = getGeminiConfig();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY is not configured on the server. Your brief was not changed.",
      },
      { status: 503 }
    );
  }

  try {
    const rawParsed = await generateStructuredJson({
      systemInstruction: PATCH_SYSTEM_INSTRUCTION,
      userPrompt: buildPatchUserPrompt(replyText, currentBrief),
      responseSchema: PATCH_RESPONSE_SCHEMA,
      timeoutMs: GEMINI_TIMEOUT_MS,
      validate: (rawJson) => RawPatchResponseSchema.parse(rawJson),
    });

    const verified = processPatchProposals({
      replyText,
      currentBrief,
      checklist,
      rawProposals: rawParsed.proposals,
    });

    return NextResponse.json(PatchResponseSchema.parse(verified));
  } catch (error) {
    const reason = classifyGeminiFailure(error);
    const status = /429|rate limit/i.test(reason) ? 429 : 503;
    return NextResponse.json(
      { error: `${reason} Your brief was not changed.` },
      { status }
    );
  }
}
