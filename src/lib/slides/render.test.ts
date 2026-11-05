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

describe("箇条書き＋コード＋図解の黒い枠", () => {
  const layout = loadLayout();
  const content = {
    heading: "h",
    layout: "content-code-diagram" as const,
    bullets: ["要点1", "要点2"],
    code: "a = 1\nb = 2",
    diagram: "flowchart TD\n  A --> B",
    sources: [],
  };
  const items = contentSlideItems(layout.layouts["content-code-diagram"], content);
  const get = (key: string) => items.find((i) => i.key === key)!.box as TextBox;

  it("黒い枠を一番下に敷き、右端まで広げる", () => {
    expect(items[0].key).toBe("panel");
    const panel = get("panel");
    expect(panel.x + panel.w).toBeCloseTo(12.5);
    expect(panel.fill).toBe("1E1E1E");
    // コードの枠は下地と重ねるだけで、塗りは持たない
    expect(get("code").fill).toBeUndefined();
  });

  it("図は黒い枠の中の、コードの右に収まる", () => {
    const panel = get("panel");
    const code = get("code");
    const diagram = get("diagram");
    expect(diagram.x).toBeGreaterThanOrEqual(code.x + code.w);
    expect(diagram.x + diagram.w).toBeLessThanOrEqual(panel.x + panel.w);
    expect(diagram.y).toBeGreaterThanOrEqual(panel.y);
    expect(diagram.y + diagram.h).toBeLessThanOrEqual(panel.y + panel.h);
  });

  it("コードか図が無いスライドには黒い下地を敷かない", () => {
    const noDiagram = contentSlideItems(layout.layouts["content-code-diagram"], { ...content, diagram: undefined });
    expect(noDiagram.some((i) => i.key === "panel")).toBe(false);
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

describe("箇条書き＋コード＋図解（コードと図を近づける）", () => {
  const layout = loadLayout();
  const items = (bullets: string[]) =>
    contentSlideItems(layout.layouts["content-code-diagram"], {
      heading: "h",
      bullets,
      sources: [],
      layout: "content-code-diagram",
      code: "a = 1\nb = 2",
      diagram: "x",
    });
  const box = (list: ReturnType<typeof items>, key: string) => list.find((i) => i.key === key)!.box;

  it("コードの枠は一番長い行までに詰め、図はそのすぐ右から左寄せで始める（箇条書きが長くても離れない）", () => {
    const long = items(["とても長い箇条書きの文でコードの枠まで広げようとしても、コードは広がらない例です"]);
    const code = box(long, "code");
    const diagram = box(long, "diagram") as { x: number; align: string };
    expect(code.w).toBeLessThan(3);
    expect(diagram.x - (code.x + code.w)).toBeLessThan(0.5);
    expect(diagram.align).toBe("left");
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
