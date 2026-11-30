import Anthropic from "@anthropic-ai/sdk";
import { getAuthUser, createClient } from "@/lib/supabase/server";
import { researchDeck } from "@/lib/slides/research";
import { parseSections, ResearchRequestSchema } from "@/lib/slides/types";
import { courseContext, deckDetail, parseCurriculum, summarizeDeck, termLabel } from "@/lib/slides/courses";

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

  // 授業の第何回として作るときは、授業の情報と前の回までの要約を集める（どれも本人の行だけ。RLS）
  const supabase = await createClient();
  let course: string | undefined;
  const { courseId, term, sessionNo } = parsed.data;
  if (courseId && term && sessionNo) {
    const { data: c } = await supabase
      .from("courses")
      .select("name, language, minutes, curriculum, curriculum_second, clients(name)")
      .eq("id", courseId)
      .maybeSingle();
    if (!c) return Response.json({ error: "授業が見つかりません。" }, { status: 400 });
    const { data: made } = await supabase
      .from("decks")
      .select("term, session_no, title, summary, sections, created_at")
      .eq("course_id", courseId)
      .order("created_at", { ascending: false });
    // この回より前の回だけ（前期の回は後期のどの回よりも前）。並べるための通し番号を付ける
    const order = (t: string | null, no: number) => (t === "second" ? 1000 : 0) + no;
    const current = order(term, sessionNo);
    // 同じ回を作り直したときは、いちばん新しいものだけを使う
    const latest = new Map<number, { order: number; label: string; title: string; summary: string; sections: unknown }>();
    for (const p of made ?? []) {
      if (!p.session_no || (p.term !== "first" && p.term !== "second")) continue;
      const o = order(p.term, p.session_no);
      if (o >= current || latest.has(o)) continue;
      latest.set(o, { order: o, label: `${termLabel(p.term)}第${p.session_no}回`, title: p.title, summary: p.summary, sections: p.sections });
    }
    const previous = [...latest.values()].sort((a, b) => a.order - b.order);
    // 直前の回（いちばん後ろの前の回）は、要約だけでなく中身も読ませる
    const last = previous.at(-1);
    const client = c.clients as unknown as { name: string } | null;
    course = courseContext({
      clientName: client?.name ?? "",
      course: { name: c.name, language: c.language, minutes: c.minutes },
      term,
      plans: parseCurriculum(term === "first" ? c.curriculum : c.curriculum_second),
      sessionNo,
      previous,
      lastDetail: last ? deckDetail(parseSections(last.sections)) : undefined,
    });
  }

  // 長い依頼なので、進み具合を1行ずつの JSON（NDJSON）で流す。最後の行は { done } か { error }
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (line: object) => controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      try {
        const deck = await researchDeck(parsed.data, (stage) => send({ stage }), course);
        send({ stage: "save" });
        // 履歴に残す。保存に失敗しても、調べた内容は画面に返して無駄にしない
        const { data, error } = await supabase
          .from("decks")
          .insert({
            title: deck.title,
            subtitle: deck.subtitle,
            sections: deck.sections,
            sources: deck.sources,
            ...(courseId && term && sessionNo ? { course_id: courseId, term, session_no: sessionNo, summary: summarizeDeck(deck.sections) } : {}),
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
  return "スライド案を作れませんでした。少し待ってから、もう一度「リサーチしてスライド案を作る」を押してください。";
}
