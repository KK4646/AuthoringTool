import { describe, expect, it } from "vitest";
import type { FreeSlide, SlideElement } from "./elements";
import { duplicateSlideAt, insertSlide, moveSlideBy, removeSlideAt, replaceSlide, setShape, addElement, duplicate, fitRect, newId, placeRect, removeElement, reorder, resizeRect, setContent, setRect, setStyle, SLIDE_H, SLIDE_W } from "./freeOps";

const style = { fontSize: 20, color: "FFFFFF", bold: false, align: "left" as const, valign: "top" as const };
const text = (id: string, x = 1, y = 1): SlideElement => ({ id, type: "text", role: "free", x, y, w: 3, h: 1, text: id, style });
const slides = (): FreeSlide[] => [{ id: "s0", background: "b.png", backgroundColor: "000000", elements: [text("a"), text("b"), text("c")] }];
const ids = (s: FreeSlide[]) => s[0].elements.map((e) => e.id);

describe("freeOps", () => {
  it("位置と大きさは刻みに合わせ、スライドの外へ出さない", () => {
    const moved = setRect(slides(), 0, "a", { x: -2, y: 99, w: 3, h: 1 });
    expect(moved[0].elements[0]).toMatchObject({ x: 0, y: SLIDE_H - 1, w: 3, h: 1 });
    const snapped = setRect(slides(), 0, "a", { x: 1.02, y: 1.07, w: 3.01, h: 1 });
    expect(snapped[0].elements[0]).toMatchObject({ x: 1, y: 1.05, w: 3 });
  });

  it("小さくしすぎず、スライドより大きくもしない", () => {
    expect(fitRect({ x: 0, y: 0, w: 0, h: 0 })).toMatchObject({ w: 0.3, h: 0.3 });
    expect(fitRect({ x: 5, y: 5, w: 99, h: 99 })).toEqual({ x: 0, y: 0, w: SLIDE_W, h: SLIDE_H });
  });

  it("元のスライドは書き換えない", () => {
    const before = slides();
    setRect(before, 0, "a", { x: 3, y: 3, w: 2, h: 2 });
    expect(before[0].elements[0]).toMatchObject({ x: 1, y: 1 });
  });

  it("書式を変える。undefined を渡した項目は消える（塗りなし）", () => {
    const filled = setStyle(slides(), 0, "a", { bold: true, fill: "FF0000" });
    expect(filled[0].elements[0]).toMatchObject({ style: { bold: true, fill: "FF0000" } });
    const cleared = setStyle(filled, 0, "a", { fill: undefined });
    expect("fill" in (cleared[0].elements[0] as { style: object }).style).toBe(false);
  });

  it("中身は要素の種類に合う形のときだけ変える", () => {
    expect(setContent(slides(), 0, "a", "新しい文")[0].elements[0]).toMatchObject({ text: "新しい文" });
    expect(setContent(slides(), 0, "a", ["配列"])[0].elements[0]).toMatchObject({ text: "a" });
  });

  it("重ね順を変える", () => {
    expect(ids(reorder(slides(), 0, "a", "front"))).toEqual(["b", "c", "a"]);
    expect(ids(reorder(slides(), 0, "c", "back"))).toEqual(["c", "a", "b"]);
    expect(ids(reorder(slides(), 0, "b", "forward"))).toEqual(["a", "c", "b"]);
    expect(ids(reorder(slides(), 0, "a", "backward"))).toEqual(["a", "b", "c"]);
  });

  it("複製は新しい id で、少しずらした位置の一番手前に置く", () => {
    const { slides: next, id } = duplicate(slides(), 0, "a");
    expect(id).not.toBeNull();
    expect(ids(next)).toEqual(["a", "b", "c", id]);
    expect(next[0].elements[3]).toMatchObject({ x: 1.3, y: 1.3 });
    expect(duplicate(slides(), 0, "zzz").id).toBeNull();
  });

  it("新しい id は既にあるものと重ならない", () => {
    const s = slides();
    s[0].elements.push(text("e3"));
    expect(s[0].elements.map((e) => e.id)).not.toContain(newId(s[0]));
  });

  it("要素を足す・消す", () => {
    const { slides: added, id } = addElement(slides(), 0, (newId) => text(newId));
    expect(ids(added)).toEqual(["a", "b", "c", id]);
    expect(ids(removeElement(added, 0, "b"))).toEqual(["a", "c", id]);
  });

  it("掴んだ辺と反対側は動かさずに大きさを変え、最小の大きさで止める", () => {
    const r = { x: 2, y: 2, w: 4, h: 2 };
    expect(resizeRect(r, "se", 1, 1)).toEqual({ x: 2, y: 2, w: 5, h: 3 });
    expect(resizeRect(r, "nw", 1, 1)).toEqual({ x: 3, y: 3, w: 3, h: 1 });
    // 小さくしすぎたら最小で止まり、右下の角が動かない
    expect(resizeRect(r, "w", 99, 0)).toEqual({ x: 5.7, y: 2, w: 0.3, h: 2 });
    expect(resizeRect(r, "n", 0, 99)).toMatchObject({ y: 3.7, h: 0.3 });
  });
});

describe("placeRect", () => {
  it("刻みに合わせず、スライドの中に収めるだけ", () => {
    const placed = placeRect(slides(), 0, "a", { x: 1.02, y: 1, w: 11.7, h: 1 });
    expect(placed[0].elements[0]).toMatchObject({ x: 1.02, w: 11.7 });
  });
});

describe("setShape", () => {
  const shapes = (): FreeSlide[] => [
    { id: "s0", background: "b.png", backgroundColor: "000000", elements: [{ id: "r", type: "shape", shape: "rect", x: 1, y: 1, w: 2, h: 2, fill: "FF0000" }, text("t")] },
  ];

  it("塗りと線を変え、undefined を渡すと消える", () => {
    const next = setShape(shapes(), 0, "r", { line: "FFFFFF", lineWidth: 3, fill: undefined });
    expect(next[0].elements[0]).toEqual({ id: "r", type: "shape", shape: "rect", x: 1, y: 1, w: 2, h: 2, line: "FFFFFF", lineWidth: 3 });
  });

  it("図形でない要素は変えない", () => {
    expect(setShape(shapes(), 0, "t", { fill: "00FF00" })[0].elements[1]).toEqual(text("t"));
  });
});

describe("スライドの操作", () => {
  const deck = (): FreeSlide[] => ["a", "b", "c"].map((id) => ({ id, background: "x.png", backgroundColor: "000000", elements: [] }));
  const order = (s: FreeSlide[]) => s.map((x) => x.id);

  it("入れる・消す・入れ替える", () => {
    expect(order(insertSlide(deck(), 0, { ...deck()[0], id: "n" }))).toEqual(["a", "n", "b", "c"]);
    expect(order(insertSlide(deck(), -1, { ...deck()[0], id: "n" }))).toEqual(["n", "a", "b", "c"]);
    expect(order(removeSlideAt(deck(), 1))).toEqual(["a", "c"]);
    expect(order(moveSlideBy(deck(), 0, 1))).toEqual(["b", "a", "c"]);
    expect(moveSlideBy(deck(), 0, -1)).toEqual(deck());
  });

  it("最後の1枚は消せない", () => {
    const one = deck().slice(0, 1);
    expect(removeSlideAt(one, 0)).toBe(one);
  });

  it("複製は新しい id で直後に入り、中身は別のオブジェクト", () => {
    const base = deck();
    base[1].elements = [text("t")];
    const { slides, index } = duplicateSlideAt(base, 1);
    expect(index).toBe(2);
    expect(order(slides)).toHaveLength(4);
    expect(slides[2].id).not.toBe("b");
    expect(slides[2].elements[0]).not.toBe(slides[1].elements[0]);
  });

  it("置き換え", () => {
    expect(order(replaceSlide(deck(), 1, { ...deck()[0], id: "z" }))).toEqual(["a", "z", "c"]);
  });
});
