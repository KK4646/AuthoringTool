import type { DiagramSpec } from "../spec";
import { ARROW, BORDERS, INK, PASTELS, SHADOW, esc, frame } from "./common";

type Steps = Extract<DiagramSpec, { type: "steps" }>;

// 段階の図：番号と項目を横に並べたカードを、横長の枠なら横に、それ以外は縦に並べる。
// どのカードも同じ大きさ・番号と項目は同じ背景色（番号だけ別の色にしない）
export function buildSteps(spec: Steps, f: number, W: number, H: number): string {
  const n = spec.steps.length;
  const horizontal = W >= H * 1.4 && n <= 3; // 4つ以上は、横に並べると1枚ごとの幅が狭くなるので縦に並べる
  const gap = Math.round(f * 1.4);
  const arrow = (dir: "right" | "down") =>
    `<div style="flex:0 0 ${gap}px;display:flex;align-items:center;justify-content:center">` +
    `<svg width="${Math.round(f * 1.1)}" height="${Math.round(f * 1.1)}" viewBox="0 0 24 24" style="transform:rotate(${dir === "right" ? 0 : 90}deg)">` +
    `<path d="M4 12h14M12 5l7 7-7 7" fill="none" stroke="${ARROW}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`;
  const cards = spec.steps
    .map((s, i) => {
      const k = i % PASTELS.length;
      // 1行目: 番号と項目名を横に並べる。2行目: 一言の説明（番号の下にも回り込ませて、カードの幅いっぱいに置く）
      const head =
        `<div style="display:flex;flex-direction:row;align-items:center;gap:${f * 0.7}px">` +
        `<div style="flex:0 0 auto;font-weight:700;font-size:${f * 1.8}px;line-height:1;color:${INK}">${i + 1}</div>` +
        `<div data-text data-fit style="flex:1 1 0;min-width:0;font-weight:700;font-size:${f * 1.15}px;line-height:1.3;color:${INK}">${esc(s.title)}</div></div>`;
      const desc = s.text ? `<div data-text style="font-size:${f * 0.9}px;line-height:1.45;color:${INK}">${esc(s.text)}</div>` : "";
      return (
        `<div data-fit style="flex:1 1 0;min-width:0;min-height:0;box-sizing:border-box;overflow:hidden;background:${PASTELS[k]};border:3px solid ${BORDERS[k]};border-radius:6px;${SHADOW}` +
        `padding:${f * 0.8}px ${f * 1}px;display:flex;flex-direction:column;justify-content:center;gap:${f * 0.5}px">${head}${desc}</div>`
      );
    })
    .join(arrow(horizontal ? "right" : "down"));
  // 横並びは、いちばん背の高いカードに全部の高さをそろえる（行の高さは内容で決まり、align-items:stretch でそろう）
  return frame(
    W,
    H,
    `<div style="position:absolute;inset:${f * 0.5}px;display:flex;flex-direction:column;justify-content:center">` +
      `<div style="display:flex;flex-direction:${horizontal ? "row" : "column"};align-items:stretch;${horizontal ? "" : "flex:1 1 0;min-height:0;"}">${cards}</div></div>`,
  );
}
