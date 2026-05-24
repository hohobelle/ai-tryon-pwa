import { NextResponse } from "next/server";
import { runTryOn } from "@/lib/tryon-service";
import { tryOnRequestSchema } from "@/lib/validators";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = tryOnRequestSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "参数格式不正确", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const body = parsed.data;

  try {
    const result = await runTryOn({
      sessionId: body.sessionId,
      personImage: body.person_image,
      clothImage: body.cloth_image,
      clothMask: body.cloth_mask,
      userApiKey: body.user_api_key,
      userPrompt: body.user_prompt,
      options: body.options,
    });

    return NextResponse.json({
      result_image_url: result.resultImage,
      runtime_used: result.runtimeUsed,
      fallback_applied: result.fallbackApplied,
      model_used: result.modelUsed,
      persisted: false,
      privacy: "generated_and_deleted_immediately",
    });
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "API 调用失败，请稍后重试";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
