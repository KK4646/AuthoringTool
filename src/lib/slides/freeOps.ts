import type { ElementStyle, FreeSlide, SlideElement } from "@/lib/slides/elements";

// 自由編集の操作。どれも元のスライドを書き換えず、新しい並びを返す（元に戻す履歴に積みやすいように）

export const SLIDE_W = 13.333;
export const SLIDE_H = 7.5;
// 小さくしすぎて見えなくなる・掴めなくなるのを防ぐ最小の大きさ（インチ）
export const MIN_SIZE = 0.3;
// 動かす・大きさを変えるときの刻み（インチ）
export const GRID = 0.05;

const round = (n: number) => Math.round(n / GRID) * GRID;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
// 浮動小数点の誤差を丸める（0.15000000000000002 のような値を保存しない）
const tidy = (n: number) => Math.round(n * 1000) / 1000;

type Rect = { x: number; y: number; w: number; h: number };

// 枠をスライドの中に収める。大きさは MIN_SIZE 以上、スライドの大きさ以下
export function fitRect(r: Rect): Rect {
  const w = clamp(r.w, MIN_SIZE, SLIDE_W);
  const h = clamp(r.h, MIN_SIZE, SLIDE_H);
  return {
    x: tidy(clamp(r.x, 0, SLIDE_W - w)),
    y: tidy(clamp(r.y, 0, SLIDE_H - h)),
    w: tidy(w),
    h: tidy(h),
  };
}

// スライド1枚の要素の並びを置き換える（slides の index 番目）
function withElements(slides: FreeSlide[], slideIndex: number, update: (els: SlideElement[]) => SlideElement[]): FreeSlide[] {
  return slides.map((s, i) => (i === slideIndex ? { ...s, elements: update(s.elements) } : s));
}

const patch = (id: string, change: (el: SlideElement) => SlideElement) => (els: SlideElement[]) =>
  els.map((el) => (el.id === id ? change(el) : el));

/** 位置と大きさを変える。刻みに合わせ、スライドの外に出さない */
export function setRect(slides: FreeSlide[], slideIndex: number, id: string, rect: Rect): FreeSlide[] {
  const next = fitRect({ x: round(rect.x), y: round(rect.y), w: round(rect.w), h: round(rect.h) });
  return withElements(slides, slideIndex, patch(id, (el) => ({ ...el, ...next })));
}

/** 文字の書式を変える（文字・箇条書きの要素だけ） */
export function setStyle(slides: FreeSlide[], slideIndex: number, id: string, change: Partial<ElementStyle>): FreeSlide[] {
  return withElements(
    slides,
    slideIndex,
    patch(id, (el) => {
      if (el.type !== "text" && el.type !== "list") return el;
      const style = { ...el.style, ...change };
      // 値が undefined の項目は消す（塗りなしにするとき）
      for (const key of Object.keys(style) as (keyof ElementStyle)[]) if (style[key] === undefined) delete style[key];
      return { ...el, style };
    }),
  );
}

/** 文字・箇条書きの中身を変える */
export function setContent(slides: FreeSlide[], slideIndex: number, id: string, content: string | string[]): FreeSlide[] {
  return withElements(
    slides,
    slideIndex,
    patch(id, (el) => {
      if (el.type === "text" && typeof content === "string") return { ...el, text: content };
      if (el.type === "list" && Array.isArray(content)) return { ...el, lines: content };
      return el;
    }),
  );
}

/** 重ね順を変える。並びの後ろほど手前に描かれる */
export function reorder(
  slides: FreeSlide[],
  slideIndex: number,
  id: string,
  to: "front" | "back" | "forward" | "backward",
): FreeSlide[] {
  return withElements(slides, slideIndex, (els) => {
    const from = els.findIndex((el) => el.id === id);
    if (from < 0) return els;
    const target = { front: els.length - 1, back: 0, forward: from + 1, backward: from - 1 }[to];
    const at = clamp(target, 0, els.length - 1);
    if (at === from) return els;
    const next = [...els];
    const [moved] = next.splice(from, 1);
    next.splice(at, 0, moved);
    return next;
  });
}

// 新しい要素の id。同じスライドの中で重ならない値にする
export function newId(slide: FreeSlide): string {
  const used = new Set(slide.elements.map((el) => el.id));
  let n = slide.elements.length;
  while (used.has(`e${n}`)) n++;
  return `e${n}`;
}

/** 複製。少しずらした位置の、元の要素のすぐ手前に置く。複製した要素の id を一緒に返す */
export function duplicate(slides: FreeSlide[], slideIndex: number, id: string): { slides: FreeSlide[]; id: string | null } {
  const slide = slides[slideIndex];
  const el = slide?.elements.find((e) => e.id === id);
  if (!slide || !el) return { slides, id: null };
  const copyId = newId(slide);
  const rect = fitRect({ x: el.x + 0.3, y: el.y + 0.3, w: el.w, h: el.h });
  const copy = { ...structuredClone(el), ...rect, id: copyId };
  return {
    slides: withElements(slides, slideIndex, (els) => [...els, copy]),
    id: copyId,
  };
}

/** 要素を足す（一番手前）。足した要素の id を一緒に返す */
export function addElement(
  slides: FreeSlide[],
  slideIndex: number,
  make: (id: string) => SlideElement,
): { slides: FreeSlide[]; id: string } {
  const id = newId(slides[slideIndex]);
  return { slides: withElements(slides, slideIndex, (els) => [...els, make(id)]), id };
}

/** 要素を消す */
export function removeElement(slides: FreeSlide[], slideIndex: number, id: string): FreeSlide[] {
  return withElements(slides, slideIndex, (els) => els.filter((el) => el.id !== id));
}
