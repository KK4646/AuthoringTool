import type { DiagramSpec } from "../spec";
import { ARROW, BORDERS, INK, PASTELS, SHADOW, esc, frame } from "./common";

type Steps = Extract<DiagramSpec, { type: "steps" }>;

// 段階の図：番号付きのカードを、横長の枠なら横に、それ以外は縦に並べる。カードの大きさは枠を等分する
export function buildSteps(spec: Steps, f: number, W: number, H: number): string {
  const n = spec.steps.length;
  const horizontal = W >= H * 1.4 && n <= 4;
  const gap = Math.round(f * 1.4);
  const arrow = (dir: "right" | "down") =>
    `<div style="flex:0 0 ${gap}px;display:flex;align-items:center;justify-content:center">` +
    `<svg width="${Math.round(f * 1.1)}" height="${Math.round(f * 1.1)}" viewBox="0 0 24 24" style="transform:rotate(${dir === "right" ? 0 : 90}deg)">` +
    `<path d="M4 12h14M12 5l7 7-7 7" fill="none" stroke="${ARROW}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`;
  const cards = spec.steps
    .map((s, i) => {
      const k = i % PASTELS.length;
      const badge = `<div style="flex:0 0 auto;width:${f * 1.8}px;height:${f * 1.8}px;border-radius:50%;background:${INK};border:3px solid ${BORDERS[k]};color:#F5F7FB;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:${f}px">${i + 1}</div>`;
      const text = `<div data-fit style="display:flex;flex-direction:column;gap:${f * 0.3}px;min-width:0;${horizontal ? "text-align:center;align-items:center;" : ""}">` +
        `<div data-text style="font-weight:700;font-size:${f * 1.1}px;line-height:1.3;color:${INK}">${esc(s.title)}</div>` +
        (s.text ? `<div data-text style="font-size:${f * 0.88}px;line-height:1.4;color:${INK}">${esc(s.text)}</div>` : "") +
        `</div>`;
      return (
        `<div data-fit style="flex:1 1 0;min-width:0;min-height:0;box-sizing:border-box;overflow:hidden;${horizontal ? "" : ""}background:${PASTELS[k]};border:3px solid ${BORDERS[k]};border-radius:16px;${SHADOW}` +
        `padding:${f * 0.7}px ${f * 1}px;display:flex;${horizontal ? "flex-direction:column;align-items:center;justify-content:center;" : "flex-direction:row;align-items:center;"}gap:${f * 0.8}px">${badge}${text}</div>`
      );
    })
    .join(arrow(horizontal ? "right" : "down"));
  return frame(W, H, `<div style="position:absolute;inset:${f * 0.5}px;display:flex;flex-direction:${horizontal ? "row" : "column"};justify-content:center;${horizontal ? "align-items:center;" : ""}">${cards}</div>`);
}
