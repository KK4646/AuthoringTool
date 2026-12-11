import { z } from "zod";
import type { Layout, TextBox } from "@/lib/slides/layout";
import { contentSlideItems, renderDeck, type RenderedSlide, type SlideItem } from "@/lib/slides/render";
import type { Deck, Subsection } from "@/lib/slides/types";

/**
 * 自由編集用のスライドの形。スライドを「要素の一覧」で持ち、各要素が位置・大きさ・書式を自分で持つ
 * （置き方 config/layout.json は、最初に要素を並べる雛形になる）。単位はインチ（スライドは幅13.333 × 高さ7.5）。
 * 文字・箇条書き・コード・図解は今の描画（SlideItem）と同じ中身で、図形と画像は自由編集で足す。
 */

// 文字の書式と枠の見た目（TextBox から位置と大きさを除いたもの）
export const ElementStyleSchema = z.object({
  fontSize: z.number(),
  color: z.string(),
  bold: z.boolean(),
  italic: z.boolean().optional(),
  align: z.enum(["left", "center", "right"]),
  valign: z.enum(["top", "middle", "bottom"]),
  fontFace: z.string().optional(),
  fill: z.string().optional(),
  inset: z.number().optional(),
});
export type ElementStyle = z.infer<typeof ElementStyleSchema>;

// 要素の役割。置き方の枠（BoxKey）・表紙の題・自由に足した要素。調べ直しや雛形の当て直しが、役割で対応する要素を探す
export const ROLES = [
  "heading",
  "body",
  "left",
  "right",
  "leftLabel",
  "rightLabel",
  "caption",
  "bubbleLarge",
  "bubbleSmall",
  "code",
  "codeBar",
  "panel",
  "title",
  "subtitle",
  "free",
] as const;
export type Role = (typeof ROLES)[number];

const geometry = { id: z.string(), x: z.number(), y: z.number(), w: z.number(), h: z.number() };

export const ElementSchema = z.discriminatedUnion("type", [
  // 1つの文（コードもここ。役割が code）
  z.object({ ...geometry, type: z.literal("text"), role: z.enum(ROLES), text: z.string(), style: ElementStyleSchema }),
  // 箇条書き（1要素が1項目。bullet が false なら点なし）
  z.object({
    ...geometry,
    type: z.literal("list"),
    role: z.enum(ROLES),
    lines: z.array(z.string()),
    bullet: z.boolean(),
    style: ElementStyleSchema,
  }),
  // 図形（段階3）
  z.object({
    ...geometry,
    type: z.literal("shape"),
    shape: z.enum(["rect", "ellipse", "line", "arrow"]),
    fill: z.string().optional(),
    line: z.string().optional(),
    lineWidth: z.number().optional(),
  }),
  // 画像（段階3）。path は Storage のバケットの中のキー
  z.object({
    ...geometry,
    type: z.literal("image"),
    path: z.string(),
    alt: z.string().optional(),
    aspect: z.number().optional(), // 取り込んだときの縦横比（幅 ÷ 高さ）。「縦横比を戻す」で使う
  }),
]);
export type SlideElement = z.infer<typeof ElementSchema>;

// 図解は 2026-11-28 に廃止した。古い自由編集のスライドにある図解の要素（役割 diagram）は、読むときに外す
const withoutDiagramElements = (raw: unknown) =>
  raw && typeof raw === "object" && Array.isArray((raw as { elements?: unknown }).elements)
    ? { ...raw, elements: (raw as { elements: { role?: string }[] }).elements.filter((el) => el?.role !== "diagram") }
    : raw;

export const FreeSlideSchema = z.preprocess(
  withoutDiagramElements,
  z.object({
    id: z.string(),
    background: z.string(), // public/ からの相対パス
    backgroundColor: z.string(),
    elements: z.array(ElementSchema),
  }),
);
export type FreeSlide = z.infer<typeof FreeSlideSchema>;

// DB の slides (jsonb) を検証して読む。形が崩れていたら null（呼び出し側は sections から作り直す）
export function parseFreeSlides(value: unknown): FreeSlide[] | null {
  const parsed = z.array(FreeSlideSchema).safeParse(value);
  return parsed.success ? parsed.data : null;
}

const styleOf = (box: TextBox): ElementStyle => {
  const style: Partial<TextBox> = { ...box };
  for (const key of ["x", "y", "w", "h"] as const) delete style[key];
  return style as ElementStyle;
};
const boxOf = (el: { x: number; y: number; w: number; h: number }, style: ElementStyle): TextBox => ({
  x: el.x,
  y: el.y,
  w: el.w,
  h: el.h,
  ...style,
});

// 要素の id。スライド番号と要素の順番から作るので、同じ内容からは同じ id になる（変換のテストを安定させるため）
const elementId = (slide: number, index: number) => `s${slide}e${index}`;

/** 今の描画（renderDeck）の1枚を、要素の並びに直す */
export function toFreeSlide(rendered: RenderedSlide, slideIndex: number): FreeSlide {
  return {
    id: `s${slideIndex}`,
    background: rendered.background,
    backgroundColor: rendered.backgroundColor,
    elements: rendered.items.map((item, index): SlideElement => {
      const { x, y, w, h } = item.box;
      // 図形・画像は sections から作る描画には出てこない（自由編集で足すだけ）
      if (item.kind === "shape" || item.kind === "image") throw new Error("図形・画像は sections から作れません");
      const base = { id: elementId(slideIndex, index), x, y, w, h, role: item.key, style: styleOf(item.box) };
      return item.kind === "text"
        ? { ...base, type: "text", text: item.text }
        : { ...base, type: "list", lines: item.lines, bullet: item.bullet };
    }),
  };
}

/** スライド案全体（sections）から、自由編集用のスライドの並びを作る。見た目は今のプレビュー・pptx と同じ */
export function deckToFreeSlides(deck: Deck, layout: Layout): FreeSlide[] {
  return renderDeck(deck, layout).map(toFreeSlide);
}

/**
 * 自由編集用のスライドを、プレビューと pptx が描く形（SlideItem の並び）に直す。
 */
export function toRenderedSlides(slides: FreeSlide[]): RenderedSlide[] {
  return slides.map((slide) => ({
    background: slide.background,
    backgroundColor: slide.backgroundColor,
    items: slide.elements.flatMap((el): SlideItem[] => {
      const frame = { x: el.x, y: el.y, w: el.w, h: el.h };
      switch (el.type) {
        case "text":
          return [{ key: el.role, box: boxOf(el, el.style), kind: "text", text: el.text }];
        case "list":
          return [{ key: el.role === "title" || el.role === "subtitle" ? "free" : el.role, box: boxOf(el, el.style), kind: "list", lines: el.lines, bullet: el.bullet }];
        case "shape":
          return [{ key: "shape", box: frame, kind: "shape", shape: el.shape, fill: el.fill, line: el.line, lineWidth: el.lineWidth }];
        case "image":
          return [{ key: "image", box: frame, kind: "image", path: el.path, alt: el.alt }];
      }
    }),
  }));
}

/**
 * 本文スライド1枚分の中身（見出し・箇条書きなど）を、置き方の雛形に従って要素に並べた1枚にする。
 * 空のスライドの追加（雛形から）と、調べ直した中身の差し替えで使う。中身が空の枠も要素にして、あとから書き込めるようにする
 */
export function contentFreeSlide(layout: Layout, content: Subsection, id: string): FreeSlide {
  const def = layout.layouts[content.layout ?? "content"];
  const slide = toFreeSlide(
    { background: def.background, backgroundColor: def.backgroundColor, items: contentSlideItems(def, content, true) },
    0,
  );
  return { ...slide, id, elements: slide.elements.map((el, i) => ({ ...el, id: `e${i}` })) };
}
