import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST() {
  return NextResponse.json({
    success: true,
    message: "当前版本为无记录模式：生成后即删，无需清理。",
  });
}
