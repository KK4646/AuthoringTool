import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { BetaMessageParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { z } from "zod";
import { isFullSlideType } from "@/lib/diagram/spec";
import { canDrawDiagram } from "@/lib/diagram/render";
import { MINDSET } from "@/lib/slides/mindset";
import { nestLines } from "@/lib/slides/nesting";
import { loadLayout } from "@/lib/slides/layout";
import type { Deck, Outline, ResearchRequest, Section, Source, Subsection } from "@/lib/slides/types";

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
export type SlideTopic = { topic: string; heading: string };

// 中項目・小項目の一覧を、本文スライドの並び順の話題の一覧にする。
// 小項目があれば小項目ごとに1枚（中項目そのものは調べない）、無ければ中項目1枚
export function listSlideTopics(outlines: Outline[]): SlideTopic[] {
  return outlines.flatMap(({ heading, subheadings }) =>
    subheadings.length === 0
      ? [{ topic: `中項目「${heading}」`, heading }]
      : subheadings.map((sub) => ({ topic: `中項目「${heading}」の小項目「${sub}」`, heading: sub })),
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
${context.course ? `${context.course}\n` : ""}${context.target ? `- 資料を読む人は「${context.target}」です。その人に合う言葉と深さで要点を選ぶ\n` : ""}${urls.length > 0 ? `- 次のページは必ず読み（web_fetch）、内容を取り入れてください。足りない部分だけ検索で補う\n${urls.map((u) => `  - ${u}`).join("\n")}\n` : ""}- スライドごとに「【スライド番号】」の見出しを付け、要点を日本語の箇条書き（5項目程度まで）でまとめる
- 各スライドで、見る人の悩みや得られる成果につながる情報を優先して集める
- 具体的な事実・数値・年を優先し、信頼できる情報源（公的機関・論文・大手報道など）を使う
- 情報が古い可能性があるものは時点を明記する
- プログラミングなどコードで示すと分かりやすい話題は、短いコード例もメモに含める
- 手順・流れ・仕組み・原因と結果・時系列の変化がある話題は、図にできるよう、段階や要素とそのつながりを
  「A → B → C」の形でもメモに含める`,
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
  "diagram",
  "diagram-full",
  "content-diagram",
  "content-code-diagram",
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
  diagram: string;
};

// normalizeSlide で切りそろえる上限（config/layout.json の content）
type SlideLimits = {
  maxBullets: number;
  maxCodeBullets: number;
  maxCodeLines: number;
  maxComboCodeLines: number;
  maxHeadings?: number; // 無ければ maxBullets
  maxDetails?: number; // 無ければ説明行は付けない
};

// 本文スライドの見出し・出典以外の中身
export type SlideBody = Omit<Subsection, "heading" | "sources">;

function prettyJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

// AI の返した1枚を、置き方に必要な項目がそろった形に直す。足りなければ1つのコンテンツに戻し、
// 置き方で使わない項目は捨てる
export function normalizeSlide(
  raw: ComposedSlide,
  limits: SlideLimits,
  // 図のデータを使ってよいか。無ければ中身は問わない（古い履歴や手で書いた記法を扱うため）。
  // AI の返したデータは、検査して描けるものだけを使う
  canDraw?: (layout: AiLayout, diagram: string) => boolean,
): SlideBody {
  const { maxBullets } = limits;
  const clean = (list: string[]) =>
    list.map((t) => t.trim()).filter(Boolean).slice(0, maxBullets);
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
    .slice(0, limits.maxCodeLines)
    .join("\n");
  const drawn = raw.diagram.trim();
  // 検査を通ったデータ（JSON）は、編集画面で直しやすいよう字下げして保存する
  const diagram = drawn && (!canDraw || canDraw(raw.layout, drawn)) ? (canDraw ? prettyJson(drawn) : drawn) : "";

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
    case "diagram-full":
      // 画面全体に図だけを置く（箇条書きは持たない）
      if (diagram) return { layout: "diagram-full", bullets: [], diagram };
      break;
    case "diagram":
      if (diagram && isFullSlideType(diagram)) return { layout: "diagram-full", bullets: [], diagram };
      if (diagram) return { layout: "diagram", bullets: bullets.slice(0, limits.maxCodeBullets), diagram };
      break;
    case "content-diagram":
      if (diagram && isFullSlideType(diagram)) return { layout: "diagram-full", bullets: [], diagram };
      if (diagram) return { layout: "content-diagram", bullets, diagram };
      break;
    case "content-code-diagram": {
      // コードか図の片方しか無ければ、ある方だけの置き方にする
      const short = code.split("\n").slice(0, limits.maxComboCodeLines).join("\n");
      const few = bullets.slice(0, limits.maxCodeBullets);
      if (code && diagram) return { layout: "content-code-diagram", bullets: few, code: short, diagram };
      if (diagram) return { layout: "content-diagram", bullets, diagram };
      if (code) return { layout: "code", bullets: few, code };
      break;
    }
  }
  // 「1つのコンテンツ」は見出し行と、その下の説明行（入れ子）にする。説明行が無ければ今までどおり平らな箇条書き
  if (raw.layout === "content" && (raw.details ?? []).some((d) => d.some((t) => t.trim()))) {
    const headings = raw.bullets.map((t) => t.trim());
    const items = headings
      .map((heading, i) => ({ heading, details: (raw.details?.[i] ?? []).slice(0, limits.maxDetails ?? 0) }))
      .filter((it) => it.heading)
      .slice(0, limits.maxHeadings ?? maxBullets);
    return { layout: "content", bullets: nestLines(items) };
  }
  return { layout: "content", bullets: [...bullets, ...right].slice(0, maxBullets) };
}

// AI の返した図のデータを、使う置き方の枠の大きさで実際に描けるか調べる関数。
// 左の文の長さで図の幅が変わるので、いちばん狭い幅・設定の幅・広い幅の3通りで確かめる
function diagramChecker(): (layout: AiLayout, diagram: string) => boolean {
  const layouts = loadLayout().layouts;
  return (layout, diagram) => {
    const box = layouts[layout]?.diagram;
    if (!box) return false;
    // 全画面は枠が決まっている。左の文で幅が変わる置き方は、狭い幅・設定の幅・広い幅の3通りで確かめる
    if (layout === "diagram-full") return canDrawDiagram(diagram, [[box.w * 100, box.h * 100]]);
    return canDrawDiagram(diagram, [Math.min(box.w, 4.9), box.w, Math.max(box.w, 7)].map((w) => [w * 100, box.h * 100]));
  };
}

// リサーチのメモから、全スライド分の置き方と本文を1回の依頼で作る。戻り値は topics と同じ並び
async function composeSlides(
  title: string,
  topics: SlideTopic[],
  notes: string,
): Promise<SlideBody[]> {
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
        diagram: z.string(),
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

置き方の選び方（内容に合うものを選ぶ。迷ったら content）
- 後から手で直さなくて済むよう、次に当てはまるスライドは必ずその置き方にする
  - プログラミングの話題で、値の変化・処理の順番・仕組みのどれかがある（変換・計算・条件分岐・繰り返し・関数の呼び出しなど）
    → 必ず content-code-diagram（実際のコードと、その動きの図を並べる。図だけ・コードだけにしない）
  - プログラミング・コマンド・設定ファイルなどで、書き方そのものを見せる話題（文法・書式・コマンドの一覧など）→ code
  - 手順・流れ・仕組み・原因と結果・時系列の変化など、段階やつながりを図で見せられる話題 → diagram か content-diagram
    （図の補足に要点を並べたいときは content-diagram）
  - 割合・内訳（pie）・大きさの比較（bar）・時間の変化（line）・2軸での位置づけ（quadrant）・段階を踏む流れ（steps）・循環（cycle）・表（matrix）・数字の強調（stats）・絞り込み（funnel）・重なり（venn）の図は、必ず diagram-full にする（右に小さく置かない）
  - 図を見れば分かることを言い直すだけの箇条書き（「三つの段階」「画面とサーバーのやり取り」など）は付けない。図だけで伝わるなら diagram-full にする。箇条書きを付けるのは、図に書かれていない理由・注意点・補足があるときだけ
  - ただし code・diagram・diagram-full・content-diagram・content-code-diagram を合わせて全体の半分までにする
- content: 見出し＋箇条書き1段。資料として読める密度にするため、bullets に見出し行を${limits.maxHeadings}項目以内（1項目全角${limits.maxHeadingChars}文字以内。
  「〜の役割」のように何についてかを示す）、details に各見出し行の下の説明行を${limits.maxDetails}行以内ずつ（details[i] が bullets[i] の説明。
  1行全角${limits.maxDetailChars}文字以内で、具体的な事実・理由・例を書く）。見出し行だけで終わらせず、全ての見出し行に説明行を付ける。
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
- diagram: 流れ・手順・仕組み・関係を図で見せると分かりやすいもの。左に短い説明、右に図を大きく見せる。
  bullets に${limits.maxCodeBullets}項目以内の短い説明（1項目全角${limits.maxCharsPerColumnBullet}文字以内）、diagram に図のデータ（JSON）
- diagram-full: 画面全体に図だけを置く（見出し＋図）。数値の比較・割合・推移・2軸での位置づけなど、図そのものが主役の話題。
  bullets は空 []、diagram に図のデータ（JSON。画面は横長なので、どの種類の図でも使える）
- content-diagram: 左に要点の箇条書き、右に図。bullets に${limits.maxBullets}項目以内、1項目全角${limits.maxCharsPerColumnBullet}文字以内、
  diagram に図のデータ（JSON。右の枠は縦長に近いので、flow なら direction は TD にする）
- content-code-diagram: プログラミングの話題で、仕組みの図と実際のコードの両方があると分かりやすいもの。左上に要点、左下にコード、右に図。
  bullets に${limits.maxCodeBullets}項目以内（1項目全角${limits.maxCharsPerColumnBullet}文字以内）、
  code に図と同じ内容を表す短いコード（${limits.maxComboCodeLines}行以内・1行半角${limits.maxComboCodeLineChars}文字以内）、diagram に図のデータ（JSON）
- 図のデータ（diagram・content-diagram・content-code-diagram の diagram）は JSON の文字列で書く。座標や色は書かない（こちらで計算する）。
  必ず "type" を持ち、内容に最も合う種類を次から選ぶ。決まった形から外れると図が作れないので、項目名と個数の上限を守る
  - 手順・流れ・分かれ道・原因と結果・関係（相関図）→ {"type":"flow","direction":"TD","nodes":[{"id":"a","label":"文字","shape":"box"}],
    "edges":[{"from":"a","to":"b","label":"短い文字（任意）"}]}
    shape は box・round（始まりと終わり）・diamond（条件の判断）。ノードは10個以内・1つ全角28文字以内、矢印は16本以内・文字は全角14文字以内。
    すべてのノードをどれかの矢印につなぐ。条件で分かれる・戻る・合流する形も使ってよい。相関図は、矢印の label に関係（「売る」「含む」など）を書く
    担当者・システム・部署ごとに処理を分けて見せたい流れは、帯（スイムレーン）を使う:
    "lanes":[{"id":"u","label":"利用者"},{"id":"s","label":"画面"}]（2〜4本・label は全角10文字以内）を足し、すべてのノードに "lane":"u" のように帯の id を書く。
    1つの帯のノードは6個以内。帯を使うときも、矢印は edges に同じ形で書く
  - 1つのテーマから広がる要素・分類 → {"type":"mindmap","root":"テーマ","branches":[{"label":"枝","children":["葉"]}]}
    枝は2〜6個・全角16文字以内、葉は枝ごとに4個以内・全体で14個以内・全角18文字以内
  - 年や時期ごとの出来事 → {"type":"timeline","events":[{"when":"2017年","label":"出来事","detail":"一言の補足（任意）"}]}
    （2〜6個。when は全角10文字以内、label は全角34文字以内、detail は全角44文字以内。detail は label の言い直しにせず、理由・影響・具体例を書く）
  - 人やシステムの間のやり取りの順番 → {"type":"sequence","actors":["利用者","画面"],"messages":[{"from":"利用者","to":"画面","label":"ボタンを押す"}]}
    登場者は2〜5人・全角10文字以内、メッセージは8個以内・全角22文字以内。from と to は actors にある名前（同じ名前は不可）
  - 段階を踏む流れ → {"type":"steps","steps":[{"title":"見出し","text":"短い説明（任意）"}]}（2〜5個。title は全角14文字以内、text は全角40文字以内）
  - 割合・内訳 → {"type":"pie","unit":"%","items":[{"label":"名前","value":45}]}（2〜8個。value は正の数）
  - 大きさの比較 → {"type":"bar","unit":"件","items":[{"label":"名前","value":120}]}（2〜8個。value は0以上）
  - 時間による変化 → {"type":"line","unit":"人","points":[{"label":"1月","value":120}]}（3〜8個。label は全角8文字以内）
  - 2つの軸で位置づけ → {"type":"quadrant","xAxis":["左","右"],"yAxis":["下","上"],"points":[{"label":"名前","x":0.2,"y":0.8}]}（2〜8個。x・y は 0〜1）
  - 繰り返す流れ（PDCA など、最後から最初へ戻る）→ {"type":"cycle","center":"題（任意）","steps":[{"title":"計画","text":"短い説明（任意）"}]}（3〜6個。title は全角12文字以内、text は全角26文字以内）
  - 段階ごとに行動・気持ち・課題などを並べて見せたい → {"type":"matrix","columns":["知る","試す"],"rows":[{"label":"行動","cells":["記事を読む","無料版を使う"]}]}
    （列2〜5個・全角10文字以内、行1〜4個・label は全角8文字以内、cells は列と同じ個数・全角26文字以内）
  - 成果・件数・割合などの数字を目立たせる → {"type":"stats","items":[{"value":"120件","label":"名前","note":"補足（任意）"}]}（2〜4個。value は全角8文字以内）
  - 絞り込み・階層（上が多く下が少ない）→ {"type":"funnel","levels":[{"label":"記事を見た人","value":"1000"}]}（3〜5段。label は全角16文字以内、value は全角8文字以内）
  - 2〜3個の集合の重なり・共通点 → {"type":"venn","sets":["好きなこと","得意なこと"],"overlap":"重なりの言葉（任意）"}（集合は全角10文字以内）
  - pie・bar・line・stats の数値は、リサーチメモに書かれている数値だけを使う。メモにない数値を作らない（数値が無ければ別の種類にする）
  - 同じ資料の中で、同じ種類の図を続けない。内容に合うなら、流れ図だけでなくグラフ・相関図・4象限なども選ぶ
- 選んだ置き方で使わない項目は空（"" や []）にする。details は content のときだけ使い、それ以外は []

書き方
- 文字数は枠に収めるため厳守。体言止めなどで簡潔に
- コードや記号の並び（{ } ; = + - など）を、箇条書き・説明文・吹き出しに書かない。コードを見せたいときは
  code の置き方を選んで code に書く。他の置き方では、コードの意味を日本語で説明する
- メモにない情報は加えない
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
    return normalizeSlide(slide, limits, diagramChecker());
  });
}

// 本文スライドごとの中身（listSlideTopics と同じ並び）を、中項目・小項目の形に戻す
export function assembleSections(outlines: Outline[], bodies: SlideBody[]): Section[] {
  let i = 0;
  return outlines.map(({ heading, subheadings }) => {
    if (subheadings.length === 0) {
      return { heading, ...bodies[i++], sources: [] };
    }
    const subsections = subheadings.map((sub) => ({ heading: sub, ...bodies[i++], sources: [] }));
    return { heading, bullets: [], sources: [], subsections };
  });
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
  return {
    title: req.title,
    subtitle: req.subtitle,
    sections: assembleSections(req.sections, bodies),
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
}): Promise<{ body: SlideBody; sources: Source[] }> {
  const topics = listSlideTopics([{ heading: req.heading, subheadings: req.subheading ? [req.subheading] : [] }]);
  const { notes, sources } = await researchAll(req.title, topics, SINGLE_SLIDE_SEARCHES);
  const [body] = await composeSlides(req.title, topics, notes);
  return { body, sources };
}
