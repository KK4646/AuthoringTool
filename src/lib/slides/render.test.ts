import type { TextBox } from "./layout";
import { describe, expect, it } from "vitest";
import { loadLayout } from "@/lib/slides/layout";
import { contentSlideItems, renderDeck } from "@/lib/slides/render";

describe("contentSlideItems（文字の大きさの調整）", () => {
  const layout = loadLayout();
  const sizeOf = (items: ReturnType<typeof contentSlideItems>, key: string) => (items.find((i) => i.key === key)!.box as TextBox).fontSize;

  it("短い箇条書きは設定より大きくし、長い箇条書きは設定のまま", () => {
    const base = layout.layouts.content.body!.fontSize;
    const short = contentSlideItems(layout.layouts.content, { heading: "h", bullets: ["短い", "文"], sources: [] });
    const long = contentSlideItems(layout.layouts.content, { heading: "h", bullets: ["あ".repeat(45)], sources: [] });
    expect(sizeOf(short, "body")).toBeGreaterThan(base);
    expect(sizeOf(long, "body")).toBe(base);
  });

  it("コードの置き方は、コード枠を説明のすぐ下に行数ぶんの高さで置く", () => {
    const c = layout.layouts.code;
    const items = contentSlideItems(c, { heading: "h", layout: "code", bullets: ["説明"], code: "a = 1\nb = 2", sources: [] });
    const code = items.find((i) => i.key === "code")!.box;
    expect(code.y).toBeLessThan(c.code!.y);
    expect(code.h).toBeLessThan(c.code!.h);
  });
});

describe("contentSlideItems（入れ子の箇条書き）", () => {
  const layout = loadLayout();
  const box = (bullets: string[]) =>
    contentSlideItems(layout.layouts.content, { heading: "h", bullets, sources: [], layout: "content" }).find(
      (i) => i.key === "body",
    )!.box as TextBox;

  it("量が少なければ設定より大きく（28pt まで）、多ければ枠に収まるよう小さくする（10pt まで）", () => {
    const base = layout.layouts.content.body!.fontSize;
    const few = ["見出し", "\t説明です"];
    const many = Array.from({ length: 4 }, (_, i) => [`見出し${i}`, ...Array.from({ length: 3 }, () => "\t" + "あ".repeat(80))]).flat();
    expect(box(few).fontSize).toBeGreaterThan(base);
    expect(box(few).fontSize).toBeLessThanOrEqual(28);
    expect(box(many).fontSize).toBeLessThan(base);
    expect(box(many).fontSize).toBeGreaterThanOrEqual(10);
  });
});

describe("fitItems（文字があふれないようにする）", () => {
  const layout = loadLayout();
  const items = (content: Parameters<typeof contentSlideItems>[1]) => contentSlideItems(layout.layouts[content.layout ?? "content"], content);
  const sizeOf = (list: ReturnType<typeof contentSlideItems>, key: string) => (list.find((i) => i.key === key)!.box as TextBox).fontSize;

  it("長すぎる見出しは、1行に収まるよう小さくする（18pt まで）。短ければそのまま", () => {
    const base = layout.layouts.content.heading!.fontSize;
    const short = items({ heading: "短い見出し", bullets: ["a"], sources: [], layout: "content" });
    const long = items({ heading: "とても長い見出しで、一行には到底収まらないほど文字が多く並んでいる例です", bullets: ["a"], sources: [], layout: "content" });
    expect(sizeOf(short, "heading")).toBe(base);
    expect(sizeOf(long, "heading")).toBeLessThan(base);
    expect(sizeOf(long, "heading")).toBeGreaterThanOrEqual(18);
  });

  it("折り返しで高さが足りなくなる箇条書きは、収まるまで小さくする", () => {
    const base = layout.layouts.content.body!.fontSize;
    const bullets = Array.from({ length: 12 }, () => "あ".repeat(60));
    expect(sizeOf(items({ heading: "h", bullets, sources: [], layout: "content" }), "body")).toBeLessThan(base);
  });

  it("横に長いコードは、枠の幅に収まるまで小さくする", () => {
    const base = layout.layouts.code.code!.fontSize;
    const code = "x".repeat(120);
    expect(sizeOf(items({ heading: "h", bullets: [], sources: [], layout: "code", code }), "code")).toBeLessThan(base);
  });
});

describe("全ての置き方の設定（config/layout.json）", () => {
  it("置き方の一覧（SLIDE_LAYOUTS）のすべてに設定がある", async () => {
    const { SLIDE_LAYOUTS } = await import("@/lib/slides/types");
    const layouts = loadLayout().layouts;
    for (const key of SLIDE_LAYOUTS) expect(layouts[key], key).toBeDefined();
  });
});

describe("renderDeck（区切りと見出しの名前）", () => {
  it("中項目の区切りが小項目の前に入り、名前つきの見出しは「名前｜小項目名」になる", () => {
    const layout = loadLayout();
    const slide = (heading: string, label?: string) => ({ heading, bullets: ["a"], sources: [], ...(label ? { label } : {}) });
    const deck = {
      title: "T",
      subtitle: "",
      sources: [],
      sections: [{ heading: "中A", bullets: [], sources: [], subsections: [slide("小1", "概要説明"), slide("小1")] }],
    };
    const texts = renderDeck(deck, layout).map((s) => {
      const h = s.items.find((i) => i.key === "heading" && i.kind === "text");
      return h && h.kind === "text" ? h.text : undefined;
    });
    // 表紙（見出し枠なし）・目次・区切り・小項目2枚
    expect(texts).toEqual([undefined, "アジェンダ", "中A", "概要説明｜小1", "小1"]);
  });
});

describe("コード（上）＋説明（出力が長いとき）", () => {
  it("出力が8行でも、コード枠は上限で止まり、説明の枠が1.9インチ以上残る", () => {
    const layout = loadLayout().layouts["code-top"];
    const code = Array.from({ length: 8 }, (_, i) => `${i} 行目の出力`).join("\n");
    const items = contentSlideItems(layout, { heading: "h", layout: "code-top", bullets: ["a", "b", "c"], code, sources: [] });
    const box = (key: string) => items.find((i) => i.key === key)!.box as TextBox;
    expect(box("code").fontSize).toBeLessThan(19);
    expect(box("code").y + box("code").h).toBeLessThanOrEqual(box("body").y);
    expect(box("body").h).toBeGreaterThanOrEqual(1.9);
  });
});
