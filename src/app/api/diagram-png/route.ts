import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { screenshotDiagram } from "@/lib/diagram/server/screenshot";

// B案の試作：図のデータを受け取り、サーバーのブラウザで描いた PNG を返す。ログイン必須
export const maxDuration = 60;

const BodySchema = z.object({ spec: z.unknown(), W: z.number().min(50).max(3000), H: z.number().min(50).max(3000) });

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: "ログインしてください" }, { status: 401 });

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "入力の形が違います" }, { status: 400 });

  const started = Date.now();
  try {
    const png = await screenshotDiagram(new URL(request.url).origin, parsed.data.spec, parsed.data.W, parsed.data.H);
    return new NextResponse(new Uint8Array(png), {
      headers: { "Content-Type": "image/png", "X-Render-Ms": String(Date.now() - started) },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "描けませんでした" }, { status: 500 });
  }
}
