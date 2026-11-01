import Anthropic from "@anthropic-ai/sdk";
import { getAuthUser, createClient } from "@/lib/supabase/server";
import { researchDeck } from "@/lib/slides/research";
import { ResearchRequestSchema } from "@/lib/slides/types";

// Web検索を含むため時間がかかる（公開環境での上限秒数）
export const maxDuration = 300;

export async function POST(request: Request) {
  // APIキーを使うので、ログインしている人だけに限る
  const user = await getAuthUser();
  if (!user) {
    return Response.json({ error: "ログインしてください。" }, { status: 401 });
  }

  const parsed = ResearchRequestSchema.safeParse(await request.json());
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }

  // 長い依頼なので、進み具合を1行ずつの JSON（NDJSON）で流す。最後の行は { done } か { error }
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (line: object) => controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      try {
        const deck = await researchDeck(parsed.data, (stage) => send({ stage }));
        send({ stage: "save" });
        // 履歴に残す。保存に失敗しても、調べた内容は画面に返して無駄にしない
        const supabase = await createClient();
        const { data, error } = await supabase
          .from("decks")
          .insert({
            title: deck.title,
            subtitle: deck.subtitle,
            sections: deck.sections,
            sources: deck.sources,
          })
          .select("id")
          .single();
        if (error) {
          console.error("履歴の保存に失敗", error);
          send({ done: { deck, id: null, saveError: "履歴への保存に失敗しました。" } });
        } else {
          send({ done: { deck, id: data.id } });
        }
      } catch (err) {
        console.error(err);
        send({ error: toMessage(err) });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

// エラーを画面に出す日本語メッセージに変換する
function toMessage(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) {
    return "APIキーが未設定か無効です。.env.local の ANTHROPIC_API_KEY を確認してください。";
  }
  if (err instanceof Anthropic.RateLimitError) {
    return "APIの利用上限に達しました。少し待ってから再実行してください。";
  }
  if (err instanceof Anthropic.APIError) {
    return `Claude API エラー (${err.status}): ${err.message}`;
  }
  if (err instanceof Error) return err.message;
  return "不明なエラーが発生しました。";
}
