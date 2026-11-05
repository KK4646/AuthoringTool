import fs from "node:fs";
import path from "node:path";
import PptxGenJS from "pptxgenjs";
import { diagramKey } from "@/lib/slides/diagram";
import { codeLines, CODE_COLORS } from "@/lib/slides/codeHighlight";
import { hasNesting, isSub, lineText, paragraphGap, subFontSize } from "@/lib/slides/nesting";
import { breaksOf, splitRunsAt } from "@/lib/slides/wrap";
import { loadLayout, type TextBox } from "@/lib/slides/layout";
import { toRenderedSlides, type FreeSlide } from "@/lib/slides/elements";
import { renderDeck, type RenderedSlide, type SlideItem } from "@/lib/slides/render";
import type { Deck } from "@/lib/slides/types";

type Slide = ReturnType<PptxGenJS["addSlide"]>;
type TextProps = NonNullable<Parameters<Slide["addText"]>[1]>;

// 背景画像（アプリに同梱した public/ の画像）を敷く。ファイルが無ければ設定の背景色で塗る
function setBackground(slide: Slide, imagePath: string, color: string) {
  const file = path.join(process.cwd(), "public", imagePath);
  slide.background = fs.existsSync(file) ? { path: file } : { color };
}

// 設定ファイルの文字枠の値を pptxgenjs のオプションに変換する
function boxOptions(box: TextBox, fontFace: string): TextProps {
  return {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fontSize: box.fontSize,
    color: box.color,
    bold: box.bold,
    ...(box.italic ? { italic: true } : {}),
    align: box.align,
    valign: box.valign,
    fontFace: box.fontFace ?? fontFace,
    ...(box.fill ? { fill: { color: box.fill } } : {}),
    ...(box.inset ? { margin: box.inset * 72 } : {}), // pptxgenjs の余白はポイント
    fit: "shrink" as const, // 枠からあふれたら PowerPoint 側で縮小
  };
}

// 1つの文字列を、[[色|語]] の印で色分けした区切りに変える。色の無い区切りは枠の既定の色で描かれる
function runs(text: string, paragraph: TextProps = {}, every: TextProps = {}, breaks: number[] = []) {
  const parts = splitRunsAt(text, breaks);
  return parts.map((run, i): { text: string; options: TextProps } => ({
    text: run.text,
    options: {
      ...every, // 全ての区切りに付ける設定（太字・文字の大きさ）
      ...(run.br ? { softBreakBefore: true } : {}), // 折り返しの位置での改行（箇条書きの点を増やさない）
      ...(run.color ? { color: run.color } : {}),
      // 段落の設定（箇条書き・改行）は最初の区切りにだけ付ける。途中に付けると段落が分かれる
      ...(i === 0 ? paragraph : {}),
    },
  }));
}

// 箇条書き。出典の一覧は点なしの段落にする。入れ子（見出し行＋説明行）なら、見出し行は太字、説明行は一段下げて少し小さくする
function listLines(lines: string[], bullet: boolean, fontSize: number, boxW: number) {
  const nested = hasNesting(lines);
  return lines.flatMap((line, i) => {
    const sub = isSub(line);
    const gap = nested ? paragraphGap(lines, i) : bullet ? 8 : 4;
    const paragraph: TextProps = bullet
      ? { bullet: true, paraSpaceAfter: gap, ...(sub ? { indentLevel: 1 } : {}) }
      : { paraSpaceAfter: gap };
    const every: TextProps = nested ? (sub ? { fontSize: subFontSize(fontSize) } : { bold: true }) : {};
    // 点と字下げの分（0.8、説明行は +0.4）を除いた幅で、読みやすい位置に折り返す。出典のように改行を含む行は枠まかせ
    const size = sub ? subFontSize(fontSize) : fontSize;
    const breaks = bullet ? breaksOf(lineText(line), boxW - 0.8 - (sub ? 0.4 : 0), size) : [];
    const parts = runs(lineText(line), paragraph, every, breaks);
    // 改行は1項目の最後の区切りに付ける
    parts[parts.length - 1].options = { ...parts[parts.length - 1].options, breakLine: true };
    return parts;
  });
}

// 図解（diagram.ts の diagramKey）→ 保存済みの PNG（pptxgenjs の data の形 "image/png;base64,…"）。無い図は記法の文字のまま入れる
export type DiagramImages = Map<string, string>;
// 自由編集で足した画像（images.ts のキー → "image/png;base64,…"）
export type PlacedImages = Map<string, string>;

// コードの置き方のコード。行番号を付け、エディタ風に色分けする（色の印 [[色|語]] は使わない）
function codeText(code: string) {
  return codeLines(code).flatMap((line) => {
    const parts: { text: string; options: TextProps }[] = [
      { text: `${line.number}  `, options: { color: CODE_COLORS.lineNumber } },
      ...line.runs.map((run) => ({ text: run.text, options: { color: run.color } })),
    ];
    parts[parts.length - 1].options = { ...parts[parts.length - 1].options, breakLine: true };
    return parts;
  });
}

// 図形。四角・丸は塗りと枠線、線・矢印は長い方向の中央を通る線（矢印は終わりに三角）。画面の見た目（SlidePreview の ShapeBox）に合わせる
function addShape(pptx: PptxGenJS, slide: Slide, item: Extract<SlideItem, { kind: "shape" }>) {
  const { box, shape, fill, line, lineWidth = 2 } = item;
  if (shape === "rect" || shape === "ellipse") {
    slide.addShape(shape === "rect" ? pptx.ShapeType.rect : pptx.ShapeType.ellipse, {
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      fill: fill ? { color: fill } : { type: "none" },
      line: line ? { color: line, width: lineWidth } : { type: "none" },
    });
    return;
  }
  const horizontal = box.w >= box.h;
  slide.addShape(pptx.ShapeType.line, {
    x: horizontal ? box.x : box.x + box.w / 2,
    y: horizontal ? box.y + box.h / 2 : box.y,
    w: horizontal ? box.w : 0,
    h: horizontal ? 0 : box.h,
    line: { color: line ?? "FFFFFF", width: lineWidth, ...(shape === "arrow" ? { endArrowType: "triangle" as const } : {}) },
  });
}

export async function buildPptx(deck: Deck, diagramImages: DiagramImages = new Map()): Promise<Buffer> {
  return buildPptxFromRendered(deck.title, renderDeck(deck, loadLayout()), diagramImages);
}

// 自由編集用のスライド（elements.ts）から作る。見た目は buildPptx と同じ
export async function buildPptxFromSlides(
  title: string,
  slides: FreeSlide[],
  diagramImages: DiagramImages = new Map(),
  placedImages: PlacedImages = new Map(),
): Promise<Buffer> {
  return buildPptxFromRendered(title, toRenderedSlides(slides), diagramImages, placedImages);
}

async function buildPptxFromRendered(
  title: string,
  rendered: RenderedSlide[],
  diagramImages: DiagramImages,
  placedImages: PlacedImages = new Map(),
): Promise<Buffer> {
  const font = loadLayout().fontFace;
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE"; // 16:9（13.333 × 7.5 インチ）
  pptx.title = title;

  for (const r of rendered) {
    const slide = pptx.addSlide();
    setBackground(slide, r.background, r.backgroundColor);
    for (const item of r.items) {
      if (item.kind === "shape") {
        addShape(pptx, slide, item);
        continue;
      }
      if (item.kind === "image") {
        const data = placedImages.get(item.path);
        if (data) slide.addImage({ data, x: item.box.x, y: item.box.y, w: item.box.w, h: item.box.h });
        continue;
      }
      const image = item.kind === "text" && item.key === "diagram" ? diagramImages.get(diagramKey(item.text, item.box)) : undefined;
      if (image) slide.addImage({ data: image, x: item.box.x, y: item.box.y, w: item.box.w, h: item.box.h });
      else if (item.kind === "text" && item.key === "code") slide.addText(codeText(item.text), boxOptions(item.box, font));
      else if (item.kind === "text") slide.addText(runs(item.text, {}, {}, breaksOf(item.text, item.box.w - 0.3, item.box.fontSize)), boxOptions(item.box, font));
      else slide.addText(listLines(item.lines, item.bullet, item.box.fontSize, item.box.w), boxOptions(item.box, font));
    }
  }

  return (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
}
