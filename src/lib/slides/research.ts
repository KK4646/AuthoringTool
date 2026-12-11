import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { BetaMessageParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { z } from "zod";
import { MINDSET } from "@/lib/slides/mindset";
import { GLOSSARY_TITLE, hasNesting, isGlossaryHeading, isSub, levelOf, nestLines, withLevel } from "@/lib/slides/nesting";
import { normalizeTask, sectionCodes } from "@/lib/slides/tasks";
import { DEFAULT_PAGE_TEMPLATE, PAGES_PER_SUB, type PageRoleKey } from "@/lib/slides/pageTemplate";
import { loadLayout } from "@/lib/slides/layout";
import type { Deck, Outline, ResearchRequest, Section, Source, Subsection, Task } from "@/lib/slides/types";

// API 料金を抑えるため、調べる部分は Sonnet、置き方を選んで本文に整える部分は Haiku を使う（2026-10-08）
const RESEARCH_MODEL = "claude-sonnet-5-5";
const BULLETS_MODEL = "claude-haiku-5-5";
// 安全判定で断られた場合に、サーバー側で別モデルへ自動で切り替える設定（Haiku には無い）
const FALLBACK_BETA = "server-side-fallback-2026-07-01";
// リサーチ全体で Web 検索する上限回数（1回ごとに課金され、結果も入力トークンになる）。
// 2026-10-08 にスライドごとの並行リサーチ（1枚2回まで）をやめ、全体で1回の依頼にまとめた
const MAX_SEARCHES = 5;
// 1枚だけ作り直すときの検索回数の上限
const SINGLE_SLIDE_SEARCHES = 2;

// AI の返事の長さの上限。スライドの枚数に合わせて増やし、返事が途中で切れないようにする
// （1枚あたりの量は目安。モデルの出力上限を超えないよう上で止める）
const TOKENS_PER_SLIDE = 2500;
const MIN_OUTPUT_TOKENS = 16000;
const MAX_OUTPUT_TOKENS = 64000;
function outputTokens(slideCount: number): number {
  return Math.min(MAX_OUTPUT_TOKENS, Math.max(MIN_OUTPUT_TOKENS, slideCount * TOKENS_PER_SLIDE));
}
// 返事の上限を大きくすると SDK が「長すぎる」と止めるので、待ち時間を明示する（本番の maxDuration と同じ300秒）
const REQUEST_OPTIONS = { timeout: 300_000 };
// 検索が長引いて一時停止（pause_turn）したときに再開する上限回数
const MAX_CONTINUATIONS = 3;

// APIキーはサーバー側だけで読む。NEXT_PUBLIC_ を付けないこと
function createAnthropic() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY が設定されていません。");
  return new Anthropic({ apiKey });
}

// 本文スライド1枚分の話題。topic は AI への説明用、heading はスライドの見出し
export type SlideTopic = { topic: string; heading: string; optional?: boolean; role?: PageRoleKey };

// 中項目・小項目の一覧を、本文スライドの並び順の話題の一覧にする。
// 小項目があれば小項目ごとにテンプレート（pageTemplate.ts）の枚数、無ければ中項目1枚。
// 流れは概要説明 → テストプログラム → その解説 → 実行結果の解説 → 補足（2026-12-09 に並べ替え）。
// 2〜4枚目は同じ1つのプログラムを扱う。補足は、書くことが無ければ省く（skip）
export { PAGES_PER_SUB };

export function listSlideTopics(outlines: Outline[], pagesPerSub = PAGES_PER_SUB): SlideTopic[] {
  return outlines.flatMap(({ heading, subheadings }) =>
    subheadings.length === 0
      ? [{ topic: `中項目「${heading}」`, heading }]
      : subheadings.flatMap((sub) =>
          pagesPerSub === 1
            ? [{ topic: `中項目「${heading}」の小項目「${sub}」`, heading: sub }]
            : Array.from({ length: pagesPerSub }, (_, k) => {
                const role = DEFAULT_PAGE_TEMPLATE[k];
                return {
                  topic: `中項目「${heading}」の小項目「${sub}」の${k + 1}/${pagesPerSub}枚目（${role?.focus ?? "さらに踏み込んだ内容"}。同じ小項目のほかの枚と内容を重ねない）`,
                  heading: sub,
                  optional: role?.optional ?? false,
                  role: role?.key,
                };
              }),
        ),
  );
}

// AI に渡す話題の一覧（番号付き）
function numberedTopics(topics: SlideTopic[]): string {
  return topics.map((t, i) => `${i + 1}. ${t.topic}`).join("\n");
}

// 全スライド分の話題を1回の依頼でまとめてWeb検索し、スライドごとに区切ったメモと出典を返す
async function researchAll(
  title: string,
  topics: SlideTopic[],
  maxSearches = MAX_SEARCHES,
  context: { target?: string; urls?: string[]; course?: string } = {},
): Promise<{ notes: string; sources: Source[] }> {
  const urls = context.urls ?? [];
  const client = createAnthropic();
  const messages: BetaMessageParam[] = [
    {
      role: "user",
      content: `プレゼン資料「${title}」の本文スライドに載せる内容を、Web検索で調べてください。
本文スライドは次の${topics.length}枚です。

${numberedTopics(topics)}

${MINDSET}

- Web検索は${maxSearches}回までです。複数のスライドに使える情報源をまとめて探してください
${context.course ? `${context.course}\n` : ""}${context.target ? `- 資料を読む人は「${context.target}」です。その人に合う言葉と深さで要点を選ぶ\n` : ""}${urls.length > 0 ? `- 次のページは必ず読み（web_fetch）、内容を取り入れてください。足りない部分だけ検索で補う\n${urls.map((u) => `  - ${u}`).join("\n")}\n` : ""}- スライドごとに「【スライド番号】」の見出しを付け、要点を日本語の箇条書き（8項目程度まで）でまとめる
- 名前や概要の紹介で止めず、もう一歩深掘りする（ユーザーの指示、2026-11-28）。道具・サービス・仕組みが出てきたら、
  実際の使い方（始め方・操作の手順・どこで何を押すか・具体的な設定値やコマンド・つまずきやすい所）まで調べてメモに書く。
  例: Pythonの実行環境なら「Google Colabが有名」で終わらせず、Googleアカウントで開く→新しいノートブック→セルに書いてShift+Enterで実行、まで
- 各スライドで、見る人の悩みや得られる成果につながる情報を優先して集める
- 具体的な事実・数値・年を優先し、信頼できる情報源（公的機関・論文・大手報道など）を使う
- 情報が古い可能性があるものは時点を明記する
- プログラミングなどコードで示すと分かりやすい話題は、短いコード例もメモに含める
- 小項目ごとに「概要説明（要件と新出単語）→ テストプログラム（コメントつき）→ その解説 → 実行結果 → 補足（あれば）」の順で作るので、
  そのまま動く短いプログラムと、その実行結果（画面の出力）もメモに書く
- プログラミングの新しい用語は、そのプログラムのどの書き方・どの行に当たるかもメモに書く（用語とコードを結びつけて解説するため）`,
    },
  ];

  const send = () =>
    client.beta.messages.create({
      model: RESEARCH_MODEL,
      max_tokens: outputTokens(topics.length),
      output_config: { effort: "low" },
      tools: [
        { type: "web_search_20260209", name: "web_search", max_uses: maxSearches },
        ...(urls.length > 0
          ? [{ type: "web_fetch_20260318" as const, name: "web_fetch" as const, max_uses: urls.length }]
          : []),
      ],
      messages,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
    }, REQUEST_OPTIONS);

  let response = await send();

  // 検索の途中で一時停止した場合は、そのまま送り返すと続きから再開される
  for (let i = 0; i < MAX_CONTINUATIONS && response.stop_reason === "pause_turn"; i++) {
    messages.push({ role: "assistant", content: response.content });
    response = await send();
  }

  if (response.stop_reason === "refusal") {
    throw new Error("リサーチがAIに断られました。表現を変えて試してください。");
  }

  // 本文と、本文が引用した出典URLを集める（重複は除く）。どのスライドの項目で引用されたかも添える
  const blocks: CitedBlock[] = [];
  for (const block of response.content) {
    if (block.type !== "text") continue;
    const cited = (block.citations ?? []).flatMap((c) =>
      c.type === "web_search_result_location" ? [{ title: c.title ?? c.url, url: c.url }] : [],
    );
    blocks.push({ text: block.text, cited });
  }

  // 読ませたURLは、引用として返ってこなくても出典に入れる
  const sources = attributeSources(blocks, topics);
  for (const url of urls) if (!sources.some((x) => x.url === url)) sources.push({ title: url, url });
  return { notes: blocks.map((b) => b.text).join(""), sources };
}

// メモの1ブロックと、そのブロックが引用した出典
export type CitedBlock = { text: string; cited: { title: string; url: string }[] };

// 「【3】」「【スライド3】」のようなスライド番号の見出し
const SLIDE_MARK = /【(?:スライド)?\s*(\d+)[^】]*】/g;

/**
 * 出典ごとに、使われたスライドの見出し（usedIn）を付ける。メモを「【番号】」の見出しで区切り、
 * 出典を引用したブロックが、どの番号の区間にあるかで決める（ブロックの中に見出しがあれば、それも含める。見出しの手前が空白だけなら含めない）。
 * 見出しの無いメモや範囲外の番号は無視し、その出典の usedIn は付けない。
 */
export function attributeSources(blocks: CitedBlock[], topics: SlideTopic[]): Source[] {
  const marks: { at: number; n: number }[] = [];
  const notes = blocks.map((b) => b.text).join("");
  for (const m of notes.matchAll(SLIDE_MARK)) marks.push({ at: m.index ?? 0, n: Number(m[1]) });

  const sources = new Map<string, Source>();
  let offset = 0;
  for (const block of blocks) {
    const start = offset;
    const end = offset + block.text.length;
    offset = end;
    const before = marks.filter((m) => m.at <= start).at(-1);
    const inside = marks.filter((m) => m.at > start && m.at < end);
    // ブロックの頭が見出しの直前の空白だけなら、前の区間には含めない
    const leading = inside.length > 0 ? block.text.slice(0, inside[0].at - start) : block.text;
    const numbers = [...(before && leading.trim() !== "" ? [before.n] : []), ...inside.map((m) => m.n)];
    const headings = numbers.flatMap((n) => (topics[n - 1] ? [topics[n - 1].heading] : []));
    for (const c of block.cited) {
      const prev = sources.get(c.url);
      const usedIn = [...new Set([...(prev?.usedIn ?? []), ...headings])];
      sources.set(c.url, { title: prev?.title ?? c.title, url: c.url, ...(usedIn.length > 0 ? { usedIn } : {}) });
    }
  }
  return [...sources.values()];
}

// AI が選んでよい本文の置き方。タイトルのみ・表題なしは調べた中身が載らないので、
// 詳細画面で手で選ぶ用にする
export const AI_LAYOUTS = [
  "content",
  "two-content",
  "comparison",
  "content-with-caption",
  "bubbles",
  "code",
  "code-only",
  "code-top",
] as const;
type AiLayout = (typeof AI_LAYOUTS)[number];

// AI が返す本文スライド1枚分。構造化出力で扱いやすいよう、使わない項目も空で必ず返させる
type ComposedSlide = {
  layout: AiLayout;
  bullets: string[];
  // 「1つのコンテンツ」だけで使う。bullets[i] の下にぶら下がる説明行（bullets と同じ並び）
  details?: string[][];
  right: string[];
  leftLabel: string;
  rightLabel: string;
  caption: string;
  bubbles: string[];
  code: string;
  glossary?: { term: string; description: string; points: string[] }[]; // 概要説明の枚だけ。新出単語
  supplementLabel?: string; // 補足の枚だけ、補足している内容を表す短い名前
};

// normalizeSlide で切りそろえる上限（config/layout.json の content）
type SlideLimits = {
  maxBullets: number;
  maxCodeBullets: number;
  maxCodeLines: number;
  maxCodeOnlyLines?: number; // コードのみの置き方の行数の上限（無ければ maxCodeLines）
  maxHeadings?: number; // 無ければ maxBullets
  maxDetails?: number; // 無ければ説明行は付けない
};

// 本文スライドの見出し・出典以外の中身
export type SlideBody = Omit<Subsection, "heading" | "sources">;

// 箇条書きの行の最後の「。」は付けない（ユーザーの指示、2026-12-09）
export const stripPeriod = (t: string): string => t.trim().replace(/[。．]+$/, "");

// 新出単語の解説の行。「単語解説」の見出し行の下に、短い説明なら「用語：説明」を1行（説明行）、
// 長い説明（points）なら「用語：」の下に2段目の行で並べる（2026-12-09。添付の見本の形）。単語が無ければ空
const MAX_GLOSSARY_TERMS = 4;
export function glossaryLines(glossary: NonNullable<ComposedSlide["glossary"]>, limits: SlideLimits): string[] {
  const lines = glossary
    .slice(0, MAX_GLOSSARY_TERMS)
    .flatMap(({ term, description, points }) => {
      const t = term.trim().replace(/[：:]$/, "");
      const d = stripPeriod(description);
      const ps = points.map(stripPeriod).filter(Boolean).slice(0, limits.maxDetails ?? 3);
      if (!t) return [];
      if (ps.length > 0) return [withLevel(`${t}：`, 1), ...[...(d ? [d] : []), ...ps].map((x) => withLevel(x, 2))];
      return d ? [withLevel(`${t}：${d}`, 1)] : [];
    });
  return lines.length > 0 ? [GLOSSARY_TITLE, ...lines] : [];
}

// 「1つのコンテンツ」の見出し行が多いと、文字の大きさが枚ごとに変わりすぎるので、見出し行2つずつで枚を分ける
// （ユーザーの指示、2026-12-09。2つのときの大きさにそろえる）
export const HEADINGS_PER_SLIDE = 2;
export function splitNested(body: SlideBody): SlideBody[] {
  if (body.layout !== "content" || !hasNesting(body.bullets)) return [body];
  const groups: string[][] = [];
  for (const line of body.bullets) {
    if (!isSub(line) || groups.length === 0) groups.push([line]);
    else groups[groups.length - 1].push(line);
  }
  const pages: SlideBody[] = [];
  // 説明が長い単語（2段目の行がある）の単語解説は、1枚を使ってゆったり見せる
  if (isGlossaryHeading(groups[0][0]) && groups[0].some((l) => levelOf(l) === 2) && groups.length > 1) {
    pages.push({ ...body, bullets: groups[0] });
    groups.shift();
  }
  for (let k = 0; k < groups.length; k += HEADINGS_PER_SLIDE) {
    pages.push({ ...body, bullets: groups.slice(k, k + HEADINGS_PER_SLIDE).flat() });
  }
  return pages;
}

// AI の返した1枚を、置き方に必要な項目がそろった形に直す。足りなければ1つのコンテンツに戻し、
// 置き方で使わない項目は捨てる
export function normalizeSlide(raw: ComposedSlide, limits: SlideLimits): SlideBody {
  const { maxBullets } = limits;
  const clean = (list: string[]) =>
    list.map((t) => stripPeriod(t.trim())).filter(Boolean).slice(0, maxBullets);
  const bullets = clean(raw.bullets);
  const right = clean(raw.right);
  const leftLabel = raw.leftLabel.trim();
  const rightLabel = raw.rightLabel.trim();
  const caption = raw.caption.trim();
  const bubbles = raw.bubbles.map((t) => t.trim()).filter(Boolean).slice(0, 2);
  // コードは字下げを保つため行頭の空白は残し、前後の空行と行末の空白だけ落とす
  const code = raw.code
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/^\n+|\n+$/g, "")
    .split("\n")
    .slice(0, raw.layout === "code-only" ? (limits.maxCodeOnlyLines ?? limits.maxCodeLines) : limits.maxCodeLines)
    .join("\n");

  switch (raw.layout) {
    case "comparison":
      if (right.length > 0 && leftLabel && rightLabel) {
        return { layout: "comparison", leftLabel, bullets, rightLabel, right };
      }
      if (right.length > 0) return { layout: "two-content", bullets, right };
      break;
    case "two-content":
      if (right.length > 0) return { layout: "two-content", bullets, right };
      break;
    case "content-with-caption":
      if (caption) return { layout: "content-with-caption", caption, bullets };
      break;
    case "bubbles":
      if (bubbles.length > 0) return { layout: "bubbles", bullets, bubbles };
      break;
    case "code":
      if (code) return { layout: "code", bullets: bullets.slice(0, limits.maxCodeBullets), code };
      break;
    case "code-only":
      if (code) return { layout: "code-only", bullets: [], code };
      break;
    case "code-top":
      if (code) return { layout: "code-top", bullets: bullets.slice(0, limits.maxCodeBullets), code };
      break;
  }
  // 「1つのコンテンツ」は見出し行と、その下の説明行（入れ子）にする。説明行が無ければ今までどおり平らな箇条書き
  const glossary = glossaryLines(raw.glossary ?? [], limits);
  if (raw.layout === "content" && (glossary.length > 0 || (raw.details ?? []).some((d) => d.some((t) => t.trim())))) {
    const headings = raw.bullets.map((t) => t.trim());
    const items = headings
      .map((heading, i) => ({ heading, details: (raw.details?.[i] ?? []).map(stripPeriod).slice(0, limits.maxDetails ?? 0) }))
      .filter((it) => it.heading)
      .slice(0, limits.maxHeadings ?? maxBullets);
    return { layout: "content", bullets: [...glossary, ...nestLines(items)] };
  }
  return { layout: "content", bullets: [...bullets, ...right].slice(0, maxBullets) };
}

// リサーチのメモから、全スライド分の置き方と本文を1回の依頼で作る。戻り値は topics と同じ並び。
// 省いてよい枚（豆知識）で書くことが無かったものは null
async function composeSlides(
  title: string,
  topics: SlideTopic[],
  notes: string,
): Promise<(SlideBody | null)[]> {
  const limits = loadLayout().content;
  const schema = z.object({
    slides: z.array(
      z.object({
        number: z.number().int(),
        layout: z.enum(AI_LAYOUTS),
        bullets: z.array(z.string()),
        details: z.array(z.array(z.string())),
        right: z.array(z.string()),
        leftLabel: z.string(),
        rightLabel: z.string(),
        caption: z.string(),
        bubbles: z.array(z.string()),
        code: z.string(),
        // 概要説明の枚だけ、新出単語の解説。ほかは []
        glossary: z.array(z.object({ term: z.string(), description: z.string(), points: z.array(z.string()) })),
        // 補足の枚だけ、補足している内容を表す短い名前。ほかは ""
        supplementLabel: z.string(),
        // 省いてよい枚（豆知識）で、書くことが無いとき true
        skip: z.boolean(),
      }),
    ),
  });
  const client = createAnthropic();

  const response = await client.beta.messages.parse({
    model: BULLETS_MODEL,
    max_tokens: outputTokens(topics.length),
    output_config: { effort: "low", format: betaZodOutputFormat(schema) },
    messages: [
      {
        role: "user",
        content: `プレゼン資料「${title}」の本文スライド${topics.length}枚の本文を作ります。

${numberedTopics(topics)}

${MINDSET}

次のリサーチメモをもとに、スライドごとに置き方（layout）を選び、その置き方の項目を埋めてください。
number はスライド番号です。全${topics.length}枚すべてについて作ってください。
skip は、話題に「書くことが無ければ skip を true にする」とある枚で、メモに豆知識が無いときだけ true にし、ほかは false にする。
話題に置き方（layout）の指定があるときは、その置き方にする。2〜4枚目が同じ小項目のときは、同じプログラムを扱う
プログラミングの新しい用語（キーワード・関数名・仕組みの名前など）は、言葉だけで説明せず、必ずコードと結びつけて解説する
（例: 「private（7行目の private:）を付けたメンバは、クラスの外から触れない」）。
書き終えたら、新しく出た用語を1つずつ見直し、どれもコードのどこに当たるかが分かるようになっているかを確かめ、
足りないものは用語の説明か解説の枚に、対応するコードの書き方・行を書き足してから返す

置き方の選び方（内容に合うものを選ぶ。迷ったら content）
- 後から手で直さなくて済むよう、次に当てはまるスライドは必ずその置き方にする
  - プログラミング・コマンド・設定ファイルなどで、実際のコードや書き方を見せると分かりやすい話題
    （文法・書式・変換・計算・条件分岐・繰り返し・関数の呼び出しなど）→ code
  - ただし code は全体の半分までにする
- content: 見出し＋箇条書き1段。資料として読める密度にするため、bullets に見出し行を${limits.maxHeadings}項目以内（1項目全角${limits.maxHeadingChars}文字以内。
  「〜の役割」のように何についてかを示す）、details に各見出し行の下の説明行を${limits.maxDetails}行以内ずつ（details[i] が bullets[i] の説明。
  1行全角${limits.maxDetailChars}文字以内で、具体的な事実・理由・例を書く。名前や概要の紹介で止めず、メモにある実際の使い方・手順・具体例まで踏み込む）。見出し行だけで終わらせず、全ての見出し行に説明行を付ける。
  各見出しの最後の説明行は、その見出しの内容を見る人にとっての意味に抽象化した要約にする。
  書き出しや文末の型を決めず、見出しごとに言い方を変える（同じスライドの中で、同じ書き出し・同じ文末を2回使わない）
- two-content: 2つのまとまりを左右2段で並べる。bullets（左）と right（右）にそれぞれ${limits.maxBullets}項目以内、
  1項目全角${limits.maxCharsPerColumnBullet}文字以内
- comparison: 2つのものを比べる話題（AとBの違い・長所と短所・昔と今など）。leftLabel / rightLabel に比べるものの名前
  （全角12文字以内）、bullets（左）と right（右）にそれぞれ${limits.maxBullets}項目以内、1項目全角${limits.maxCharsPerColumnBullet}文字以内
- content-with-caption: 用語や仕組みを短く説明してから要点を並べる。caption に説明文（全角${limits.maxCaptionChars}文字以内・文章）、
  bullets に${limits.maxBullets}項目以内、1項目全角${limits.maxCharsPerColumnBullet}文字以内
- bubbles: キャラクターがひとこと添えると分かりやすいもの（覚え方・注意点・まとめ）。全体の4枚に1枚程度まで。
  bullets に${limits.maxBullets}項目以内、1項目全角${limits.maxCharsPerColumnBullet}文字以内、
  bubbles に[大きい吹き出し（全角${limits.maxBubbleLargeChars}文字以内）, 小さい吹き出し（全角${limits.maxBubbleSmallChars}文字以内）]の2つ
- code: コード例を見せるスライド。bullets に${limits.maxCodeBullets}項目以内の短い説明（1項目全角${limits.maxCharsPerBullet}文字以内）、
  code にコード（${limits.maxCodeLines}行以内・1行半角${limits.maxCodeLineChars}文字以内。改行と字下げはそのまま。説明は // などのコメントで短く）
- code-top: 上にコード、下に説明。実行結果の枚で使う。code に実行したときの画面の出力、bullets に${limits.maxCodeBullets}項目以内の説明（1項目全角${limits.maxCharsPerBullet}文字以内）。話題に「実行結果」とあるときはこの置き方にする
- code-only: コードだけを大きく見せるスライド。bullets は []、code にコード（${limits.maxCodeOnlyLines}行以内・1行半角${limits.maxCodeLineChars}文字以内。
  改行と字下げはそのまま。各行の意味は // などのコメントで短く）。話題に「テストプログラム全体のソースコード」とあるときはこの置き方にする
- glossary は、話題に「新出単語」とある概要説明の枚（content）だけで使い、ほかの枚は []。その小項目で初めて出る用語を2〜4個挙げる。
  term に用語名、description に1行（全角${limits.maxDetailChars}文字以内）の意味。クラスとインスタンスのように説明が長くなりそうな用語は、
  description に要点を1行、points に2〜3行の詳しい説明（1行全角${limits.maxDetailChars}文字以内）を書く。
  points を使ってよいのは、1つの単語解説の中で最大1〜2個の用語だけ。ほかの用語は points を [] にして description の1行で済ませ、詰め込みすぎない。用語は文章の流れに埋めず、ここに並べる
- 選んだ置き方で使わない項目は空（"" や []）にする。details は content のときだけ使い、それ以外は []

書き方
- 文字数は枠に収めるため厳守。体言止めなどで簡潔に
- コードや記号の並び（{ } ; = + - など）を、箇条書き・説明文・吹き出しに書かない。コードを見せたいときは
  code の置き方を選んで code に書く。他の置き方では、コードの意味を日本語で説明する
- メモにない情報は加えない
- 「2枚目」「下の用語」のように、スライドの番号や位置を文面に書かない（並びが変わると嘘になる）。コードを指すときは「3行目」のように行で示す。「〜を覚える」のような学び方の指示や、資料の作り方の説明も書かない
- 考え方のメタな言い回し（「〜してもらう」「〜を示す」など）と、ターゲットへの呼びかけ（「皆さん」「〜な方」「あなた」など）は、見出し・説明行・要約・吹き出しのどこにも書かない

<notes>
${notes}
</notes>`,
      },
    ],
  }, REQUEST_OPTIONS);

  if (response.stop_reason === "refusal" || !response.parsed_output) {
    throw new Error("スライドの本文を作れませんでした。もう一度試してください。");
  }
  const byNumber = new Map(response.parsed_output.slides.map((s) => [s.number, s]));
  return topics.map((t, i) => {
    const slide = byNumber.get(i + 1);
    if (!slide) throw new Error(`${t.topic}の本文を作れませんでした。もう一度試してください。`);
    if (t.optional && slide.skip) return null;
    const body = normalizeSlide(slide, limits);
    // 補足の枚は、補足している内容に合わせた名前を見出しの前に付ける（総称の「補足」だけなら付けない）
    const label = stripPeriod(slide.supplementLabel ?? "").slice(0, 16);
    return t.role === "supplement" && label && label !== "補足" ? { ...body, label } : body;
  });
}

// 本文スライドごとの中身（listSlideTopics と同じ並び）を、中項目・小項目の形に戻す
export function assembleSections(outlines: Outline[], bodies: (SlideBody | null)[], pagesPerSub = PAGES_PER_SUB): Section[] {
  let i = 0;
  return outlines.map(({ heading, subheadings }) => {
    if (subheadings.length === 0) {
      // 中項目1枚は省かない（省いてよいのは小項目の豆知識だけ）
      return { heading, ...(bodies[i++] as SlideBody), sources: [] };
    }
    // 小項目1つ分の複数枚は、同じ見出しの小項目として並べる。省いた枚（null）は並べない
    const subsections = subheadings.flatMap((sub) =>
      Array.from({ length: pagesPerSub }, (_, k) => ({ b: bodies[i++], role: pagesPerSub > 1 ? DEFAULT_PAGE_TEMPLATE[k] : undefined }))
        .flatMap(({ b, role }) =>
          b === null
            ? []
            : // 補足は分けず1枚にする（見出し行は2つまで。多い分は捨てる。2026-12-10）
              (role?.key === "supplement" ? splitNested(b).slice(0, 1) : splitNested(b)).map((page) => ({
                heading: sub,
                ...page,
                // 見出しの前の名前。補足は AI が付けた名前、ほかはテンプレートの名前
                ...(role ? { role: role.key, label: role.label ?? page.label } : {}),
                sources: [],
              })),
        ),
    );
    return { heading, bullets: [], sources: [], subsections };
  });
}

// 中項目ごとのまとめ課題（コードの穴埋め）を、1回の依頼でまとめて作る。解説のコードは穴あきにせず、課題だけに使う。
// コードのある中項目だけが対象。失敗しても資料づくり全体は止めない（課題なしで返す）
async function composeTasks(title: string, sections: Section[]): Promise<Map<number, Task>> {
  const targets = sections.flatMap((s, i) => {
    const codes = sectionCodes(s);
    return codes.length > 0 ? [{ number: i + 1, heading: s.heading, codes }] : [];
  });
  if (targets.length === 0) return new Map();
  const schema = z.object({
    tasks: z.array(z.object({ number: z.number().int(), skip: z.boolean(), prompt: z.string(), code: z.string(), answer: z.string() })),
  });
  const material = targets
    .map((t) => `【${t.number}】${t.heading}\n${t.codes.map((c) => `--- ${c.heading}\n${c.code}`).join("\n")}`)
    .join("\n\n");
  try {
    const response = await createAnthropic().beta.messages.parse(
      {
        model: BULLETS_MODEL,
        max_tokens: 1500 + targets.length * 900,
        output_config: { effort: "low", format: betaZodOutputFormat(schema) },
        messages: [
          {
            role: "user",
            content: `プレゼン資料「${title}」の中項目ごとに、学習のまとめ課題（コードの穴埋め）を1つずつ作ります。
次が、中項目ごとの授業で見せたテストプログラムです。

${material}

ルール
- 中項目ごとに課題を1つ作る。number は【】の番号。中項目の中に小項目のコードが複数あるときは、それぞれの要点を1つの短いプログラムにまとめ、
  各小項目から1か所ずつ空欄にする（空欄は全体で3か所まで。1つの小項目だけに偏らせない）
- code は空欄入りのコード。空欄は ____①____ ____②____ の形で、1〜3か所。コードは15行以内・1行半角50文字以内。改行と字下げはそのまま
- answer は、空欄を埋めた完全なコード（空欄の印は残さない）
- prompt は課題文（全角45文字以内。何をするプログラムか・何が表示されるかを書く）
- 空欄にするのは、授業のコードに出てきた書き方だけ。調べないと分からないものは空欄にしない
- 空欄を埋めると、授業のコードと同じ働きをする形にする
- 課題にできない中項目は skip を true にし、ほかは空にする`,
          },
        ],
      },
      REQUEST_OPTIONS,
    );
    if (!response.parsed_output) return new Map();
    const tasks = new Map<number, Task>();
    for (const t of response.parsed_output.tasks) {
      const task = t.skip ? null : normalizeTask(t);
      if (task) tasks.set(t.number - 1, task);
    }
    return tasks;
  } catch (err) {
    console.error("まとめ課題を作れませんでした（課題なしで続けます）", err);
    return new Map();
  }
}

// 全スライド分を1回で調べ、1回で置き方を選んで本文を作り、スライド全体の内容を作る。
// 出典はスライドごとに分けず、全体で1つの一覧にする
// onStage は、画面に進み具合を出すための通知（調べ始め・本文づくり始め）
export type ResearchStage = "research" | "compose";

// course は授業の中のこの回の説明（courses.ts の courseContext）。あれば調べるときの指示に足す
export async function researchDeck(
  req: ResearchRequest,
  onStage?: (stage: ResearchStage) => void,
  course?: string,
): Promise<Deck> {
  const topics = listSlideTopics(req.sections);
  onStage?.("research");
  const { notes, sources } = await researchAll(req.title, topics, MAX_SEARCHES, { ...req, course });
  onStage?.("compose");
  const bodies = await composeSlides(req.title, topics, notes);
  const sections = assembleSections(req.sections, bodies);
  const tasks = await composeTasks(req.title, sections);
  return {
    title: req.title,
    subtitle: req.subtitle,
    sections: sections.map((s, i) => (tasks.has(i) ? { ...s, task: tasks.get(i) } : s)),
    sources,
  };
}

/**
 * 本文スライド1枚だけを調べ直して作り直す（Web 検索は2回まで）。見出しは変えず、置き方と中身と出典を返す。
 * heading は中項目、subheading は小項目（小項目の無い中項目のスライドなら無し）
 */
export async function researchSlide(req: {
  title: string;
  heading: string;
  subheading?: string;
  role?: string; // 小項目の流れの中の役割（pageTemplate.ts）。あれば、その役割の指示で作り直す
}): Promise<{ body: SlideBody; sources: Source[] }> {
  // 1枚だけ作り直すので、小項目でも1枚分だけ
  const outline = [{ heading: req.heading, subheadings: req.subheading ? [req.subheading] : [] }];
  const role = req.subheading ? DEFAULT_PAGE_TEMPLATE.find((r) => r.key === req.role) : undefined;
  const topics: SlideTopic[] = role
    ? [{ topic: `中項目「${req.heading}」の小項目「${req.subheading}」の1枚（${role.focus}）`, heading: req.subheading!, role: role.key }]
    : listSlideTopics(outline, 1);
  const { notes, sources } = await researchAll(req.title, topics, SINGLE_SLIDE_SEARCHES);
  const [body] = await composeSlides(req.title, topics, notes);
  // 1枚だけ作り直すときは省いてよい枚が無いので、null にはならない
  return { body: body as SlideBody, sources };
}
