import { z } from "zod";

// 出典1件
// usedIn は、その出典を使ったスライドの見出し（調べた時点のもの）。古い履歴には無い
export const SourceSchema = z.object({
  title: z.string(),
  url: z.string(),
  usedIn: z.array(z.string()).optional(),
});

// 本文スライドの置き方（背景と文字枠の組み合わせ。config/layout.json の layouts のキー）
export const SLIDE_LAYOUTS = [
  "content",
  "content-no-heading",
  "title-only",
  "two-content",
  "comparison",
  "content-with-caption",
  "bubbles",
  "code",
  "code-only",
  "code-top",
] as const;
export type SlideLayout = (typeof SLIDE_LAYOUTS)[number];

// 画面に出す置き方の名前（ユーザーの素材の名前に合わせる）
export const SLIDE_LAYOUT_LABELS: Record<SlideLayout, string> = {
  content: "1つのコンテンツ",
  "content-no-heading": "1つのコンテンツ(表題なし)",
  "title-only": "タイトルのみ",
  "two-content": "2つのコンテンツ",
  comparison: "比較",
  "content-with-caption": "タイトル付きのコンテンツ",
  bubbles: "吹き出しコンテンツ",
  code: "コード",
  "code-only": "コードのみ",
  "code-top": "コード（上）＋説明",
};

// 図解は 2026-11-28 に廃止した。図解の置き方で保存された古い履歴は、読むときに図を外し、
// 文字だけの置き方に読み替える（保存されたデータは書き換えない）。コード＋図解はコード、それ以外は1つのコンテンツ、
// 箇条書きも無い全画面の図はタイトルのみにする
const LEGACY_DIAGRAM_LAYOUTS: Record<string, (raw: Record<string, unknown>) => string> = {
  "content-code-diagram": () => "code",
  diagram: () => "content",
  "content-diagram": () => "content",
  "diagram-full": (raw) => (Array.isArray(raw.bullets) && raw.bullets.length > 0 ? "content" : "title-only"),
};
function withoutDiagram(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const { diagram: _diagram, ...rest } = raw as Record<string, unknown>;
  void _diagram;
  const legacy = typeof rest.layout === "string" ? LEGACY_DIAGRAM_LAYOUTS[rest.layout] : undefined;
  return legacy ? { ...rest, layout: legacy(rest) } : rest;
}

// 本文スライド1枚分の項目。layout が無ければ「1つのコンテンツ」（それより前の履歴には無い）。
// bullets は1段の箇条書き、2段の置き方では左の段。置き方で使わない項目は持っていても描かない
const slideFields = {
  heading: z.string(),
  bullets: z.array(z.string()),
  sources: z.array(SourceSchema),
  // 知らない値（将来足した置き方など）は無いものとして読み、履歴全体を壊さない
  layout: z.enum(SLIDE_LAYOUTS).optional().catch(undefined),
  right: z.array(z.string()).optional(), // 2段の置き方の右の段
  leftLabel: z.string().optional(), // 比較の左の小見出し
  rightLabel: z.string().optional(), // 比較の右の小見出し
  caption: z.string().optional(), // タイトル付きのコンテンツの左の説明文
  bubbles: z.array(z.string()).optional(), // 吹き出しの文（[大きい吹き出し, 小さい吹き出し]）
  role: z.string().optional(), // 小項目の流れ（pageTemplate.ts）の中での役割。作り直しの指示に使う
  label: z.string().optional(), // 見出しの前に付ける、何を説明する枚かの名前（pageTemplate.ts）
  code: z.string().optional(), // コードの置き方のコード（改行・字下げをそのまま保つ）
};

// 中項目ごとのまとめ課題（コードの穴埋め。2026-12-10）。code は空欄 ____①____ 入り、answer は空欄を埋めた完全なコード。
// 資料の最後のスライドとノート（.ipynb）の両方に使う。解説のコードは穴あきにしない
export const TaskSchema = z.object({
  prompt: z.string(),
  code: z.string(),
  answer: z.string(),
});
export type Task = z.infer<typeof TaskSchema>;

// 小項目1つ分のスライド内容（本文スライド1枚）
export const SubsectionSchema = z.preprocess(withoutDiagram, z.object(slideFields));

// 中項目1つ分のスライド内容。
// 小項目があれば中項目は区切りのスライドになり、小項目ごとに本文スライドを作る（bullets / sources は空）。
// 小項目が無ければ今までどおり中項目1枚。subsections は後から足した項目なので、古い履歴には無い
export const SectionSchema = z.preprocess(
  withoutDiagram,
  z.object({
    ...slideFields,
    subsections: z.array(SubsectionSchema).optional(),
    task: TaskSchema.optional(), // まとめ課題（小項目のコードを内包する。無い履歴・コードの無い中項目には無い）
  }),
);

// スライド全体。出典はスライドごとに分けず、全体で1つの一覧として持つ（2026-10-08 から）。
// それより前の履歴は中項目・小項目の sources に出典を持つので、読むときは allSources で合わせる
export const DeckSchema = z.object({
  title: z.string(),
  subtitle: z.string(),
  sections: z.array(SectionSchema),
  sources: z.array(SourceSchema).default([]),
});

export type Source = z.infer<typeof SourceSchema>;
export type Subsection = z.infer<typeof SubsectionSchema>;
export type Section = z.infer<typeof SectionSchema>;
export type Deck = z.infer<typeof DeckSchema>;

// 中項目と小項目の見出しだけの形（作成画面の入力・テンプレート）
export type Outline = { heading: string; subheadings: string[] };

// 本文スライドの枚数。小項目のある中項目は小項目の数、無ければ1枚
export function countContentSlides(outlines: Outline[]): number {
  return outlines.reduce((n, o) => n + Math.max(o.subheadings.length, 1), 0);
}

// 画面から送られてくる中項目・小項目の一覧。前後の空白を落とし、空欄は除いてから数える
export const OutlineListSchema = z
  .array(
    z.object({
      heading: z.string().trim(),
      subheadings: z.array(z.string().trim()).default([]),
    }),
  )
  .transform((list) =>
    list
      .filter((o) => o.heading !== "")
      .map((o) => ({ heading: o.heading, subheadings: o.subheadings.filter(Boolean) })),
  )
  .pipe(
    z
      .array(
        z.object({
          heading: z.string(),
          subheadings: z.array(z.string()),
        }),
      )
      .min(1, "中項目を1つ以上入力してください"),
  );

// 画面から送られてくるリサーチ依頼
export const ResearchRequestSchema = z.object({
  title: z.string().trim().min(1, "タイトルを入力してください"),
  subtitle: z.string().trim().default(""),
  // 誰に向けた資料か（任意）と、取り入れてほしいページのURL（任意・履歴には残さず、作るときだけ使う）
  target: z.string().trim().default(""),
  urls: z.array(z.url("URLの形が正しくありません")).max(5, "URLは5つまでです").default([]),
  sections: OutlineListSchema,
  // 授業の第何回として作るか（任意）。あれば前の回までの要約などを AI に渡し、履歴を授業とつなぐ
  courseId: z.uuid().optional(),
  term: z.enum(["first", "second"]).optional(),
  sessionNo: z.number().int().positive().optional(),
});

export type ResearchRequest = z.infer<typeof ResearchRequestSchema>;

// DB の sections (jsonb) を検証して読む。形が崩れていたら空にする
export function parseSections(value: unknown): Section[] {
  const parsed = z.array(SectionSchema).safeParse(value);
  return parsed.success ? parsed.data : [];
}

// DB の sources (jsonb) を検証して読む。形が崩れていたら空にする
export function parseSources(value: unknown): Source[] {
  const parsed = z.array(SourceSchema).safeParse(value);
  return parsed.success ? parsed.data : [];
}

// 出典スライド・詳細画面に載せる出典の一覧。全体の出典に、古い履歴の中項目・小項目ごとの出典を
// 足し、URL の重複を除く
export function allSources(deck: Deck): Source[] {
  const list = [
    ...deck.sources,
    ...deck.sections.flatMap((sec) => [
      ...sec.sources,
      ...(sec.subsections ?? []).flatMap((sub) => sub.sources),
    ]),
  ];
  // 同じ URL は1つにまとめ、使ったスライドの見出しは合わせる
  const merged = new Map<string, Source>();
  for (const src of list) {
    const before = merged.get(src.url);
    const usedIn = [...new Set([...(before?.usedIn ?? []), ...(src.usedIn ?? [])])];
    merged.set(src.url, { ...(before ?? src), ...(usedIn.length > 0 ? { usedIn } : {}) });
  }
  return [...merged.values()];
}
