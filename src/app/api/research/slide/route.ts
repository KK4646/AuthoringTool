import { z } from "zod";
import { getAuthUser } from "@/lib/supabase/server";
import { researchSlide } from "@/lib/slides/research";

// Web検索を含むため時間がかかる（1枚だけなので全体の依頼より短い）
export const maxDuration = 120;

const RequestSchema = z.object({
  title: z.string().trim().min(1),
  heading: z.string().trim().min(1),
  subheading: z.string().trim().optional(),
  role: z.string().trim().optional(),
});

// スライド1枚だけを調べ直して作り直す。結果は返すだけで、保存は画面側（元に戻せる形）でする
export async function POST(request: Request) {
  const user = await getAuthUser();
  if (!user) return Response.json({ error: "ログインしてください。" }, { status: 401 });

  const parsed = RequestSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "スライドの指定が不正です。" }, { status: 400 });

  try {
    return Response.json(await researchSlide(parsed.data));
  } catch (err) {
    console.error(err);
    return Response.json({ error: err instanceof Error ? err.message : "作り直しに失敗しました。" }, { status: 500 });
  }
}
