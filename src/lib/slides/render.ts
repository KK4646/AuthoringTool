import type { ContentLayout, Layout, TextBox } from "@/lib/slides/layout";
import { splitRuns } from "@/lib/slides/emphasis";
import { rowsOf } from "@/lib/slides/wrap";
import { hasNesting, isSub, lineText, paragraphGap, subFontSize } from "@/lib/slides/nesting";
import { allSources, type Deck, type Source, type Subsection } from "@/lib/slides/types";

// 本文スライドの文字枠のキー（config/layout.json の layouts.<置き方> のキーと同じ）
export type BoxKey =
  | "heading"
  | "body"
  | "left"
  | "right"
  | "leftLabel"
  | "rightLabel"
  | "caption"
  | "bubbleLarge"
  | "bubbleSmall"
  | "code"
  | "diagram"
  | "panel";

// 1枚のスライドに置く文字。list は箇条書き（1要素が1項目。出典の一覧は点なし）、text は1つの文
// 図形・画像は自由編集（elements.ts）でだけ足される。位置と大きさだけの枠（Frame）を持つ
export type Frame = { x: number; y: number; w: number; h: number };
export type ShapeKind = "rect" | "ellipse" | "line" | "arrow";

export type SlideItem =
  | { key: BoxKey | "title" | "subtitle" | "free"; box: TextBox; kind: "text"; text: string }
  | { key: BoxKey | "free"; box: TextBox; kind: "list"; lines: string[]; bullet: boolean }
  | { key: "shape"; box: Frame; kind: "shape"; shape: ShapeKind; fill?: string; line?: string; lineWidth?: number }
  | { key: "image"; box: Frame; kind: "image"; path: string; alt?: string };

export type RenderedSlide = {
  background: string; // public/ からの相対パス
  backgroundColor: string;
  items: SlideItem[];
  // 本文スライドなら、どの中項目（i）・小項目（j）か。編集と置き方の変更はこれで対象を探す
  source?: { i: number; j?: number };
};

// 左に箇条書き・右に図の置き方で、左の段の幅を文の長さに合わせて変える（図のせいで文が途中で折り返さないように。
// 2026-10-29 ユーザーの指示）。図は残りの幅を使う。左の段はこの範囲（インチ）に収める
const FLEX_TEXT_MIN = 3.0;
const FLEX_TEXT_MAX = 7.0;
const FLEX_GAP = 0.3; // 左の段と図の間
const SLIDE_RIGHT = 13.0; // 図の右端（スライドの幅は 13.333。端の飾りにかからない程度まで寄せる）

// 1行の文字の幅（インチ）。全角は文字の大きさより少し広め、半角はその6割として見積もる
function textWidth(text: string, fontSize: number): number {
  const plain = splitRuns(text).map((r) => r.text).join("");
  const em = [...plain].reduce((n, ch) => n + (ch.charCodeAt(0) < 0x2000 ? 0.6 : 1.05), 0);
  return (em * fontSize) / 72;
}

export function flexDiagramLayout(c: ContentLayout, content: Subsection): ContentLayout {
  const key = c.left ? "left" : "body";
  const text = c[key];
  const diagram = c.diagram;
  if (!text || !diagram || diagram.x <= text.x) return c;
  // 点と字下げ・枠の内側の余白の分（約0.8インチ）を足す。足りないと最後の1文字だけ折り返す
  const longest = Math.max(0, ...content.bullets.map((b) => textWidth(b, text.fontSize))) + 0.8;
  // 左の段の下にコード枠がある置き方（箇条書き＋コード＋図解）は、コードの一番長い行（行番号の分も足す）も収まる幅にする
  const code = c.code && c.code.x === text.x ? c.code : undefined;
  const codeWidth = code ? codeTextWidth(content.code ?? "", code) : 0;
  const w = Math.min(FLEX_TEXT_MAX, Math.max(FLEX_TEXT_MIN, longest, codeWidth));
  const x = text.x + w + FLEX_GAP;
  return {
    ...c,
    [key]: { ...text, w },
    ...(code ? { code: { ...code, w } } : {}),
    diagram: { ...diagram, x, w: SLIDE_RIGHT - x },
  };
}

// 箇条書き n 項目の高さ（インチ）。1行は文字の大きさの1.25倍、項目の間に 8pt、枠の上下の余白 0.2
const listHeight = (n: number, fontSize: number) => (n * (fontSize * 1.25 + 8)) / 72 + 0.2;
// コードの一番長い行の幅（インチ）。等幅の半角は文字の大きさの6割、行番号の4文字分と枠の内側の余白も足す
const codeTextWidth = (code: string, box: TextBox) =>
  Math.max(0, ...code.split("\n").map((line) => ((line.length + 4) * 0.6 * box.fontSize) / 72)) + (box.inset ?? 0.1) * 2;

// 文字の大きさは、設定の大きさからこの倍率まで、枠に収まる範囲で大きくする（中身が少ないと下が大きく空くため。
// 2026-10-29 ユーザーの指示）。見出し・図は変えない
const GROW_MAX = 1.4;
const GROW_MAX_PT = 30;

// 入れ子の箇条書き（見出し行＋説明行）の高さ（インチ）。長い行は折り返すので、行ごとに枠の幅から行数を見積もる
function nestedHeight(lines: string[], size: number, boxWidth: number): number {
  const pt = lines.reduce((sum, line, i) => {
    const sub = isSub(line);
    const fs = sub ? subFontSize(size) : size;
    const avail = boxWidth - 0.8 - (sub ? 0.4 : 0);
    const rows = rowsOf(lineText(line), avail, fs);
    return sum + rows * fs * 1.25 + paragraphGap(lines, i);
  }, 0);
  return pt / 72 + 0.2;
}

// 入れ子の箇条書きは、枠の高さに収まる最大の大きさ（設定の大きさが上限、下は 11pt）にする。
// 量が多いので、平らな箇条書きのように大きくはせず、収まらないときだけ小さくする
const NESTED_MIN_PT = 11;
const NESTED_MAX_PT = 28;
function fitNested(box: TextBox, lines: string[]): number {
  // 余白があれば設定の大きさより大きくする（枠に収まる範囲で最大。上限は 28pt まで、設定の1.3倍まで）
  let size = Math.max(box.fontSize, Math.min(NESTED_MAX_PT, Math.round(box.fontSize * 1.3)));
  while (size > NESTED_MIN_PT && nestedHeight(lines, size, box.w) > box.h) size--;
  return size;
}

// ---- 文字があふれないようにする（最後の仕上げ）----
// どの枠も、文字の量から折り返しを見積もり、枠の高さ（コードは幅も）に収まるまで文字を小さくする。
// 見出しは読みやすさのため 18pt まで、それ以外は 10pt まで。それでも収まらない分は、AI への文字数の上限で防ぐ
const FIT_MIN_PT = 10;
const FIT_MIN_HEADING_PT = 18;
const FIT_INSET = 0.2; // 枠の上下の余白の合計（インチ）

// 文章（改行で区切った段落）の高さ（インチ）。幅は枠の幅から内側の余白を引いたもの
function paragraphsHeight(text: string, size: number, boxW: number): number {
  const rows = text
    .split("\n")
    .reduce((n, part) => n + rowsOf(part, Math.max(boxW - 0.3, 0.5), size), 0);
  return (rows * size * 1.2) / 72 + 0.1;
}

// 箇条書きの高さ（インチ）。点と字下げの分（0.8）を幅から引き、項目の間の空きも足す
function bulletsHeight(lines: string[], size: number, boxW: number, bullet: boolean): number {
  if (hasNesting(lines)) return nestedHeight(lines, size, boxW);
  const pt = lines.reduce((sum, line) => {
    const rows = rowsOf(line, Math.max(boxW - 0.8, 0.5), size);
    return sum + rows * size * 1.25 + (bullet ? 8 : 4);
  }, 0);
  return pt / 72 + FIT_INSET;
}

function shrink(start: number, min: number, fits: (size: number) => boolean): number {
  let size = start;
  while (size > min && !fits(size)) size--;
  return size;
}

// コードは折り返さないので、一番長い行の幅と行数の両方を見る
function codeFits(code: string, size: number, box: TextBox): boolean {
  const inset = (box.inset ?? 0.1) * 2;
  const lines = code.split("\n");
  const width = Math.max(0, ...lines.map((l) => (l.length + 4) * 0.6)) * size / 72 + inset;
  return width <= box.w && (lines.length * size * 1.25) / 72 + inset <= box.h;
}

export function fitItems(items: SlideItem[]): SlideItem[] {
  return items.map((item) => {
    if (item.kind === "shape" || item.kind === "image") return item;
    const box = item.box;
    const start = box.fontSize;
    let size = start;
    if (item.kind === "list") {
      if (item.lines.length === 0) return item;
      size = shrink(start, FIT_MIN_PT, (f) => bulletsHeight(item.lines, f, box.w, item.bullet) <= box.h);
    } else if (item.key === "diagram" || item.key === "panel" || !item.text) {
      return item;
    } else if (item.key === "code") {
      size = shrink(start, FIT_MIN_PT, (f) => codeFits(item.text, f, box));
    } else {
      const min = ["heading", "title", "subtitle"].includes(item.key) ? FIT_MIN_HEADING_PT : FIT_MIN_PT;
      size = shrink(start, Math.min(min, start), (f) => paragraphsHeight(item.text, f, box.w) <= box.h);
    }
    return size === start ? item : { ...item, box: { ...box, fontSize: size } };
  });
}

// 箇条書きの文字を、どの項目も1行に収まり、全項目が枠の高さに収まる最大の大きさにする。
// 2段の置き方は左右で同じ大きさにそろえる。図のある置き方は左の段の幅を文に合わせているので変えない
function growLists(c: ContentLayout, content: Subsection): ContentLayout {
  if (c.diagram) return c;
  const lists: ["body" | "left" | "right", string[]][] = [
    ["body", content.bullets],
    ["left", content.bullets],
    ["right", content.right ?? []],
  ];
  let scale = Infinity;
  const fitted: Partial<Record<"body" | "left" | "right", TextBox>> = {};
  for (const [key, lines] of lists) {
    const box = c[key];
    if (!box || lines.length === 0) continue;
    if (hasNesting(lines)) {
      fitted[key] = { ...box, fontSize: fitNested(box, lines) };
      continue;
    }
    const max = Math.min(box.fontSize * GROW_MAX, Math.max(GROW_MAX_PT, box.fontSize));
    let f = box.fontSize;
    const fits = (size: number) =>
      lines.every((line) => textWidth(line, size) + 0.8 <= box.w) && listHeight(lines.length, size) <= box.h;
    while (f + 1 <= max && fits(f + 1)) f++;
    scale = Math.min(scale, f / box.fontSize);
  }
  const grow = (box: TextBox | undefined) =>
    box && (Number.isFinite(scale) && scale > 1 ? { ...box, fontSize: Math.round(box.fontSize * scale) } : box);
  // 入れ子の枠は自分で決めた大きさのまま、ほかの枠だけを大きくする
  return {
    ...c,
    body: fitted.body ?? grow(c.body),
    left: fitted.left ?? grow(c.left),
    right: fitted.right ?? grow(c.right),
  };
}

// 文章（説明文・吹き出しの文）は折り返してよいので、行数を見積もって枠の高さに収まる最大の大きさにする
// 吹き出しは枠が細いので、大きくしすぎると語の途中で何度も折り返す。説明文より小さめで止める
const PARAGRAPH_MAX_PT: Record<"caption" | "bubbleLarge" | "bubbleSmall", number> = { caption: 22, bubbleLarge: 19, bubbleSmall: 19 };
function growParagraphs(c: ContentLayout, content: Subsection): ContentLayout {
  const texts: ["caption" | "bubbleLarge" | "bubbleSmall", string | undefined][] = [
    ["caption", content.caption],
    ["bubbleLarge", content.bubbles?.[0]],
    ["bubbleSmall", content.bubbles?.[1]],
  ];
  const next = { ...c };
  for (const [key, text] of texts) {
    const box = c[key];
    if (!box || !text) continue;
    // 1行に入る幅（インチ）は枠の幅から内側の余白を引いたもの。文の幅をそれで割って行数にする
    const fits = (size: number) => {
      const lines = text.split("\n").reduce((n, part) => n + rowsOf(part, box.w - 0.3, size), 0);
      return (lines * size * 1.3) / 72 + 0.2 <= box.h;
    };
    let f = box.fontSize;
    while (f + 1 <= Math.max(box.fontSize, PARAGRAPH_MAX_PT[key]) && fits(f + 1)) f++;
    next[key] = { ...box, fontSize: f };
  }
  return next;
}

// 箇条書きの下にコード枠がある置き方（コード・箇条書き＋コード＋図解）は、コード枠を箇条書きのすぐ下に、行数に合わせた
// 高さで置く（説明とコードの間や、コード枠の下に大きな空きが残らないように）。図の無い置き方はコードの文字も大きくする
function stackCode(c: ContentLayout, content: Subsection): ContentLayout {
  const key = c.left ? "left" : "body";
  const text = c[key];
  const code = c.code;
  if (!text || !code || code.y <= text.y) return c;
  const lines = (content.code ?? "").split("\n").length;
  const textH = content.bullets.length > 0 ? listHeight(content.bullets.length, text.fontSize) : 0;
  const y = text.y + textH + 0.25;
  const room = code.y + code.h - y; // コード枠に使える高さ
  const inset = (code.inset ?? 0.1) * 2;
  const codeH = (size: number) => (lines * size * 1.25) / 72 + inset;
  let size = code.fontSize;
  if (!c.diagram) {
    const max = Math.min(code.fontSize * GROW_MAX, 26);
    while (size + 1 <= max && codeH(size + 1) <= room && codeTextWidth(content.code ?? "", { ...code, fontSize: size + 1 }) <= code.w) size++;
  }
  return {
    ...c,
    [key]: { ...text, h: Math.max(textH, 0.4) },
    code: { ...code, fontSize: size, y, h: Math.min(room, codeH(size)) },
  };
}

// 右端（見出しの右端と同じ。config/layout.json の heading は x 0.8 + w 11.7）
const PANEL_RIGHT = 12.5;
const PANEL_PAD = 0.2; // 黒い枠の端と図の間

// 箇条書き＋コード＋図解の置き方は、黒い枠（コードの枠）を右端まで広げ、その中の左にコード・右に図を入れる
// （2026-11-02、ユーザーの指示）。箇条書きは枠の上で横幅いっぱいに使う。
// 黒い塗りは文字を持たない「panel」の枠にして、コードの枠は塗りなしで重ねる
function panelCodeDiagram(c: ContentLayout, original: ContentLayout, content: Subsection): { layout: ContentLayout; panel?: TextBox } {
  const text = c.left;
  const code = c.code;
  const diagram = c.diagram;
  const fill = original.code?.fill;
  if (!text || !code || !diagram || !fill || code.y <= text.y) return { layout: c };
  // コード枠は元の下端まで使える高さにして、図もその中に収める
  const bottom = (original.code?.y ?? code.y) + (original.code?.h ?? code.h);
  const panel: TextBox = { ...code, w: PANEL_RIGHT - code.x, h: bottom - code.y, fill };
  // コードの枠は、一番長い行が収まる幅までに詰める（箇条書きの長さに引きずられて広がると、コードと図が離れて見づらいため）。
  // 図は、そのすぐ右から始めて左に寄せる
  const codeW = Math.min(code.w, codeTextWidth(content.code ?? "", code) + 0.2);
  const x = code.x + codeW + PANEL_PAD;
  return {
    panel,
    layout: {
      ...c,
      left: { ...text, w: PANEL_RIGHT - text.x },
      code: { ...code, w: codeW, fill: undefined, h: panel.h },
      diagram: { ...diagram, x, y: code.y + PANEL_PAD, w: PANEL_RIGHT - PANEL_PAD - x, h: panel.h - PANEL_PAD * 2, align: "left" },
    },
  };
}

// 本文スライド1枚分の文字枠と中身の対応。pptx もプレビューもこれを描く。
// includeEmpty を付けると中身が空の枠も返す（編集画面で空の枠に書き込めるようにするため）
export function contentSlideItems(layoutDef: ContentLayout, content: Subsection, includeEmpty = false): SlideItem[] {
  const { layout: c, panel } = panelCodeDiagram(
    stackCode(growParagraphs(growLists(flexDiagramLayout(layoutDef, content), content), content), content),
    layoutDef,
    content,
  );
  const texts: [BoxKey, TextBox | undefined, string | undefined][] = [
    ["heading", c.heading, content.heading],
    ["leftLabel", c.leftLabel, content.leftLabel],
    ["rightLabel", c.rightLabel, content.rightLabel],
    ["caption", c.caption, content.caption],
    ["bubbleLarge", c.bubbleLarge, content.bubbles?.[0]],
    ["bubbleSmall", c.bubbleSmall, content.bubbles?.[1]],
    ["code", c.code, content.code],
    ["diagram", c.diagram, content.diagram],
  ];
  // 1段の置き方は body、2段の置き方は left に、同じ bullets を書く
  const lists: [BoxKey, TextBox | undefined, string[] | undefined][] = [
    ["body", c.body, content.bullets],
    ["left", c.left, content.bullets],
    ["right", c.right, content.right],
  ];
  return fitItems([
    // 黒い枠は一番下に敷く（中身は無い）
    ...(panel && content.code && content.diagram ? [{ key: "panel" as const, box: panel, kind: "text" as const, text: "" }] : []),
    ...texts.flatMap(([key, box, text]) =>
      box && (text || includeEmpty) ? [{ key, box, kind: "text" as const, text: text ?? "" }] : [],
    ),
    ...lists.flatMap(([key, box, lines]) =>
      box && ((lines && lines.length > 0) || includeEmpty)
        ? [{ key, box, kind: "list" as const, lines: lines ?? [], bullet: true }]
        : [],
    ),
  ]);
}

// スライド全体を、1枚ずつの「背景＋文字」の並びにする（表紙 → 目次 → 本文 → 出典）
export function renderDeck(deck: Deck, layout: Layout): RenderedSlide[] {
  const slides: RenderedSlide[] = [];

  const t = layout.title;
  slides.push({
    background: t.background,
    backgroundColor: t.backgroundColor,
    items: fitItems([
      { key: "title", box: t.title, kind: "text", text: deck.title },
      ...(deck.subtitle ? [{ key: "subtitle" as const, box: t.subtitle, kind: "text" as const, text: deck.subtitle }] : []),
    ]),
  });

  const a = layout.agenda;
  slides.push({
    background: a.background,
    backgroundColor: a.backgroundColor,
    items: fitItems([
      { key: "heading", box: a.heading, kind: "text", text: "アジェンダ" },
      { key: "body", box: a.body, kind: "list", lines: deck.sections.map((s) => s.heading), bullet: true },
    ]),
  });

  const contentSlide = (content: Subsection, source: RenderedSlide["source"]): RenderedSlide => {
    const c = layout.layouts[content.layout ?? "content"];
    return { background: c.background, backgroundColor: c.backgroundColor, items: contentSlideItems(c, content), source };
  };
  const d = layout.divider;
  deck.sections.forEach((section, i) => {
    const subsections = section.subsections ?? [];
    if (subsections.length === 0) {
      slides.push(contentSlide(section, { i }));
      return;
    }
    slides.push({
      background: d.background,
      backgroundColor: d.backgroundColor,
      items: fitItems([{ key: "heading", box: d.heading, kind: "text", text: section.heading }]),
    });
    subsections.forEach((sub, j) => slides.push(contentSlide(sub, { i, j })));
  });

  // 出典（多いときは複数枚に分ける）。どのスライドで使ったかが分かれば、題の後ろに添える
  const s = layout.sources;
  const unique = allSources(deck);
  for (let i = 0; i < unique.length; i += s.maxPerSlide) {
    const page = unique.slice(i, i + s.maxPerSlide);
    slides.push({
      background: s.background,
      backgroundColor: s.backgroundColor,
      items: fitItems([
        { key: "heading", box: s.heading, kind: "text", text: i === 0 ? "出典" : "出典（続き）" },
        { key: "body", box: s.body, kind: "list", lines: page.map((src) => `${src.title}${usedInLabel(src)}\n${src.url}`), bullet: false },
      ]),
    });
  }
  return slides;
}

// 出典の題の後ろに添える、使ったスライドの見出し。長くなるので2つまで（残りは「ほか」）
function usedInLabel(src: Source): string {
  const used = src.usedIn ?? [];
  if (used.length === 0) return "";
  const shown = used.slice(0, 2).join("、");
  return `（${shown}${used.length > 2 ? ` ほか${used.length - 2}件` : ""}）`;
}
