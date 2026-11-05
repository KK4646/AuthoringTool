import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { canDrawDiagram, renderSpecText } from "./render";
import { SAMPLES } from "./samples";
import { HTML_ONLY_TYPES, isSpecText, parseSpec } from "./spec";

// 実際の枠の大きさ（インチ × 100）の例：小さめ・ほぼ正方形・横長
const SIZES: [number, number][] = [
  [490, 500],
  [520, 540],
  [760, 520],
  [1130, 540],
];

describe("図解の SVG 描画", () => {
  // HTML 版だけの種類は SVG 版を持たない（画面の Chrome で確かめる）ので、ここでは描画ではなくデータの形を確かめる
  for (const [name, spec] of Object.entries(SAMPLES)) {
    if (HTML_ONLY_TYPES.includes((spec as { type: never }).type) || (spec as { lanes?: unknown }).lanes) {
      it(`${name}: データの形が正しく、サーバーの検査は通る`, () => {
        expect(parseSpec(JSON.stringify(spec))).toMatchObject({ ok: true });
        expect(canDrawDiagram(JSON.stringify(spec), [[450, 470]])).toBe(true);
      });
      continue;
    }
    it(`${name}: どの枠の大きさでも、崩れのない SVG になる`, () => {
      for (const [W, H] of SIZES) {
        const r = renderSpecText(JSON.stringify(spec), W, H);
        expect(r, `${name} ${W}x${H}`).toMatchObject({ ok: true });
        if (r.ok) {
          expect(r.svg.startsWith("<svg")).toBe(true);
          expect(r.fontSize).toBeGreaterThanOrEqual(14);
          if (process.env.DUMP_DIR) fs.writeFileSync(`${process.env.DUMP_DIR}/${name}-${W}x${H}.svg`, r.svg);
        }
      }
    });
  }

  it("データの誤りは理由つきで断る", () => {
    expect(parseSpec("{")).toMatchObject({ ok: false });
    expect(parseSpec(JSON.stringify({ type: "pie", items: [{ label: "a", value: 1 }] }))).toMatchObject({ ok: false });
    expect(
      parseSpec(JSON.stringify({ type: "flow", nodes: [{ id: "a", label: "A" }, { id: "b", label: "B" }], edges: [{ from: "a", to: "zz" }] })),
    ).toMatchObject({ ok: false });
    expect(
      parseSpec(JSON.stringify({ type: "flow", nodes: [{ id: "a", label: "A" }, { id: "b", label: "B" }, { id: "c", label: "C" }], edges: [{ from: "a", to: "b" }] })),
    ).toMatchObject({ ok: false });
  });

  it("canDrawDiagram は、読めない・描けないデータを断り、描けるものを通す", () => {
    const sizes = [[490, 540], [660, 540], [800, 540]];
    expect(canDrawDiagram(JSON.stringify(SAMPLES.flow), sizes)).toBe(true);
    expect(canDrawDiagram("flowchart TD\n A --> B", sizes)).toBe(false);
    expect(canDrawDiagram('{"type":"pie"}', sizes)).toBe(false);
  });

  it("JSON か Mermaid かを見分ける", () => {
    expect(isSpecText('  {"type":"pie"}')).toBe(true);
    expect(isSpecText("flowchart TD\n A --> B")).toBe(false);
  });

  it("入れすぎて読めない図は失敗にする（壊れた図を返さない）", () => {
    const nodes = Array.from({ length: 10 }, (_, i) => ({ id: `n${i}`, label: "とても長い名前のノードです".repeat(2).slice(0, 26) }));
    const edges = nodes.slice(1).map((n, i) => ({ from: nodes[i].id, to: n.id, label: "ラベルあり" }));
    const r = renderSpecText(JSON.stringify({ type: "flow", nodes, edges }), 300, 200);
    expect(r.ok === false || r.fontSize >= 14).toBe(true);
  });
});
