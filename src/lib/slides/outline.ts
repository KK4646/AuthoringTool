import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { MINDSET } from "@/lib/slides/mindset";
import { OutlineListSchema, type Outline } from "@/lib/slides/types";

// 構成の提案は検索なしの短い作業なので、安い Haiku を使う
const OUTLINE_MODEL = "claude-haiku-5-5";

// 画面から送られてくる提案の依頼。構成（sections）は指定が無ければ空でよい
export const OutlineRequestSchema = z.object({
  title: z.string().trim().min(1, "タイトルを入力してください"),
  target: z.string().trim().default(""),
  urls: z.array(z.string()).default([]),
  sections: OutlineListSchema.or(z.array(z.never()).length(0)).default([]),
});
export type OutlineRequest = z.infer<typeof OutlineRequestSchema>;

export type OutlineProposal = { sections: Outline[]; comment: string };

/**
 * 構成の提案を作る。指定があれば、その中項目・小項目は一字一句そのまま残して、足したほうがよい項目だけを
 * 提案する。指定がなければ、題材・ターゲット・URLから推奨の構成を提案する
 */
export async function proposeOutline(req: OutlineRequest): Promise<OutlineProposal> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY が設定されていません。");
  const client = new Anthropic({ apiKey });

  const hasDraft = req.sections.length > 0;
  const schema = z.object({
    sections: z.array(z.object({ heading: z.string(), subheadings: z.array(z.string()) })),
    comment: z.string(),
  });
  const draft = req.sections
    .map((o, i) => `${i + 1}. ${o.heading}${o.subheadings.map((s) => `\n   - ${s}`).join("")}`)
    .join("\n");

  const response = await client.beta.messages.parse({
    model: OUTLINE_MODEL,
    max_tokens: 4000,
    output_config: { effort: "low", format: betaZodOutputFormat(schema) },
    messages: [
      {
        role: "user",
        content: `プレゼン資料の構成（中項目と、必要なら小項目）を提案してください。

${MINDSET}

題材: ${req.title}
ターゲット: ${req.target || "（指定なし。題材から推測する）"}
参考にするページ: ${req.urls.length > 0 ? req.urls.join(", ") : "（なし）"}

${
  hasDraft
    ? `利用者が指定した構成:
${draft}

- 指定した中項目・小項目は、文言も順番も変えずにすべて残す（厳守）
- そのうえで、ターゲットと題材から見て足りない項目があれば、追加する項目だけを適切な位置に差し込む
- 追加は多くても3項目まで。要らなければ追加しない`
    : `- 並び順は、見る人の悩み・困りごとが解決へ進む流れで考える（これは並びを決めるためだけの考え方で、項目名には出さない）
- 中項目は4〜7個ほど。小項目は必要なものだけ`
}

項目名（中項目・小項目）の書き方（厳守。追加する項目も同じ）
- 題材の用語そのままの、短い名詞句にする（例:「アクセス指定子」「カプセル化」「stringクラス再び」「サンプルプログラム（stringクラスの利用法）」「要点まとめ」「総まとめプログラム」）
- ターゲットを項目名に入れない（「初心者向け」「〜な方へ」「〜さんのための」など）。呼びかけ・「〜できるようになる」「〜しよう」のような訴求や成果の文も入れない
- 項目名は資料の目次になる。説明文にせず、体言止めで15文字程度までにする
- 資料の最後は「要点まとめ」のような、振り返りの項目で締める（指定された構成に無いときだけ追加を検討する）
- comment には、構成の狙いと${hasDraft ? "追加した項目とその理由" : "この並びにした理由"}を、日本語で3文以内で書く`,
      },
    ],
  });

  const out = response.parsed_output;
  if (!out) throw new Error("構成の提案を作れませんでした。もう一度試してください。");
  const clean: Outline[] = out.sections
    .map((o) => ({ heading: o.heading.trim(), subheadings: o.subheadings.map((s) => s.trim()).filter(Boolean) }))
    .filter((o) => o.heading !== "");
  // 指定した項目が1つでも消えていたら、提案を採用せず指定のままにする（厳守のため）
  const kept = req.sections.every((o) => clean.some((c) => c.heading === o.heading));
  return kept && clean.length > 0
    ? { sections: clean, comment: out.comment }
    : { sections: req.sections, comment: "指定された構成を変えずに残しました。" };
}
