import type { DiagramSpec } from "../spec";
import { BORDERS, PALE, PASTELS, SHADOW, esc, frame } from "./common";

type Bar = Extract<DiagramSpec, { type: "bar" }>;

const num = (v: number, unit: string) => `${Math.round(v * 100) / 100}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + unit;

// 横棒グラフ：左に名前、真ん中に棒（全体の長さの下地つき）、右に値
export function buildBar(spec: Bar, f: number, W: number, H: number): string {
  const max = Math.max(...spec.items.map((it) => it.value));
  const rows = spec.items
    .map((it, i) => {
      const k = i % PASTELS.length;
      const pct = max > 0 ? Math.max(2, (it.value / max) * 100) : 2;
      return (
        `<div data-text data-fit style="text-align:right;font-weight:700;font-size:${f}px;line-height:1.3;color:${PALE}">${esc(it.label)}</div>` +
        `<div style="height:${f * 1.5}px;border-radius:4px;background:#2D4472;overflow:hidden">` +
        `<div style="width:${pct}%;height:100%;border-radius:4px;background:${PASTELS[k]};border:2px solid ${BORDERS[k]};box-sizing:border-box;${SHADOW}"></div></div>` +
        `<div data-text style="font-weight:700;font-size:${f}px;color:${PALE};white-space:nowrap">${esc(num(it.value, spec.unit))}</div>`
      );
    })
    .join("");
  return frame(
    W,
    H,
    `<div style="position:absolute;inset:${f * 0.6}px;display:flex;align-items:center">` +
      `<div style="display:grid;grid-template-columns:fit-content(42%) minmax(0,1fr) max-content;column-gap:${f * 0.8}px;row-gap:${f * 1.3}px;align-items:center;width:100%">${rows}</div></div>`,
  );
}
