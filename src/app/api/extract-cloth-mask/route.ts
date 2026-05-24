import { NextResponse } from "next/server";
import { createBinaryMask } from "@/lib/image";
import { extractMaskSchema } from "@/lib/validators";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = extractMaskSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "蒙版参数无效，请重试", details: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const width = Math.max(1, Math.floor(parsed.data.user_selection.width));
    const height = Math.max(1, Math.floor(parsed.data.user_selection.height));

    const strokes = parsed.data.user_selection.strokes
      .map((stroke) => {
        const points = stroke.points
          .map((p) => ({ x: Math.max(0, Math.min(width - 1, Number(p.x))), y: Math.max(0, Math.min(height - 1, Number(p.y))) }))
          .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
        if (points.length === 1) points.push({ ...points[0] });
        return {
          points,
          brushSize: Math.max(2, Math.min(240, Math.floor(Number(stroke.brushSize) || 2))),
          mode: stroke.mode,
        };
      })
      .filter((stroke) => stroke.points.length >= 2);

    if (!strokes.length) {
      return NextResponse.json({ error: "没有可用的涂抹轨迹，请先涂抹后再保存" }, { status: 400 });
    }

    const mask = await createBinaryMask(width, height, strokes);
    return NextResponse.json({ mask_image: mask, preview_image: parsed.data.cloth_reference_image });
  } catch (error) {
    const message = error instanceof Error ? error.message : "蒙版提取失败";
    return NextResponse.json({ error: `蒙版提取失败：${message}` }, { status: 500 });
  }
}
