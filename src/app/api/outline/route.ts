import { getAuthUser } from "@/lib/supabase/server";
import { OutlineRequestSchema, proposeOutline } from "@/lib/slides/outline";

export const maxDuration = 60;

// 構成の提案を返す。保存はしない（採用するかどうかは画面側で決める）
export async function POST(request: Request) {
  const user = await getAuthUser();
  if (!user) return Response.json({ error: "ログインしてください。" }, { status: 401 });

  const parsed = OutlineRequestSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });

  try {
    return Response.json(await proposeOutline(parsed.data));
  } catch (err) {
    console.error(err);
    return Response.json({ error: err instanceof Error ? err.message : "提案に失敗しました。" }, { status: 500 });
  }
}
