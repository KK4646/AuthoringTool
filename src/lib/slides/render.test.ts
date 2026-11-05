import type { TextBox } from "./layout";
import { describe, expect, it } from "vitest";
import { loadLayout } from "@/lib/slides/layout";
import { contentSlideItems, flexDiagramLayout } from "@/lib/slides/render";

describe("flexDiagramLayout", () => {
  const c = loadLayout().layouts.diagram;
  const slide = (bullets: string[]) => ({ heading: "h", bullets, sources: [], layout: "diagram" as const, diagram: "x" });

  it("短い文なら左の段を狭め、図を広げる。長い文なら左を広げる", () => {
    const short = flexDiagramLayout(c, slide(["短い"]));
    const long = flexDiagramLayout(c, slide(["文字列の数を整数に変換して計算する（全角二十文字）"]));
    expect(short.body!.w).toBe(3.0);
    expect(long.body!.w).toBeGreaterThan(short.body!.w);
    expect(long.diagram!.w).toBeLessThan(short.diagram!.w);
    // 図の右端はそろう
    expect(short.diagram!.x + short.diagram!.w).toBeCloseTo(long.diagram!.x + long.diagram!.w);
  });

  it("左の段は7インチより広げない", () => {
    expect(flexDiagramLayout(c, slide(["あ".repeat(60)])).body!.w).toBe(7.0);
  });
});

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

describe("箇条書き＋コード＋図解（左に箇条書きとコード、右半分に図）", () => {
  const layout = loadLayout();
  const content = {
    heading: "h",
    layout: "content-code-diagram" as const,
    bullets: ["とても長い箇条書きの文で、左の段をどこまで広げようとしても広がらない例です"],
    code: "a = 1\nb = 2",
    diagram: "{}",
    sources: [],
  };
  const items = contentSlideItems(layout.layouts["content-code-diagram"], content);
  const get = (key: string) => items.find((i) => i.key === key)!.box as TextBox;

  it("コードの黒背景は、左の段のコードの枠だけ（右へ伸ばさず、図をその中に入れない）", () => {
    expect(items.some((i) => i.key === "panel")).toBe(false);
    const code = get("code");
    expect(code.fill).toBe("1E1E1E");
    expect(code.x + code.w).toBeLessThanOrEqual(get("diagram").x);
  });

  it("図は右半分に大きく置く（箇条書きの長さで狭めない）", () => {
    const diagram = get("diagram");
    expect(diagram.x).toBeGreaterThan(5.5);
    expect(diagram.w).toBeGreaterThan(6);
    expect(diagram.h).toBeGreaterThan(5);
    expect(diagram.x + diagram.w).toBeLessThanOrEqual(12.6);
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

  it("図解（全画面）は、見出しと画面全体の図だけを描く", () => {
    const c = loadLayout().layouts["diagram-full"];
    const items = contentSlideItems(c, { heading: "h", bullets: ["使わない"], sources: [], layout: "diagram-full", diagram: "{}" });
    expect(items.map((i) => i.key).sort()).toEqual(["diagram", "heading"]);
    expect(items.find((i) => i.key === "diagram")!.box.w).toBeGreaterThan(11);
  });
});
