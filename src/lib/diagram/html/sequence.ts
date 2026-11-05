import type { DiagramSpec } from "../spec";
import { ARROW, BORDERS, INK, PALE, PASTELS, SHADOW, esc, frame } from "./common";

type Sequence = Extract<DiagramSpec, { type: "sequence" }>;

// やり取りの順番：上に登場者、縦の点線、上から下へ矢印。矢印は列の中心の間を、文字は矢印の上に置く
export function buildSequence(spec: Sequence, f: number, W: number, H: number): string {
  const n = spec.actors.length;
  const center = (name: string) => ((spec.actors.indexOf(name) + 0.5) / n) * 100;
  const actors = spec.actors
    .map((a, i) => {
      const k = i % PASTELS.length;
      return `<div data-text data-fit style="flex:1 1 0;min-width:0;display:flex;justify-content:center"><div style="width:92%;box-sizing:border-box;background:${PASTELS[k]};border:3px solid ${BORDERS[k]};border-radius:5px;${SHADOW}padding:${f * 0.4}px ${f * 0.8}px;font-weight:700;font-size:${f}px;line-height:1.3;color:${INK};text-align:center">${esc(a)}</div></div>`;
    })
    .join("");
  const lifelines = spec.actors
    .map((_, i) => `<div style="position:absolute;left:${((i + 0.5) / n) * 100}%;top:0;bottom:0;border-left:2px dashed ${ARROW}"></div>`)
    .join("");
  const messages = spec.messages
    .map((m) => {
      const a = center(m.from);
      const b = center(m.to);
      const left = Math.min(a, b);
      const right = a < b;
      return (
        `<div style="position:relative;flex:1 1 0;min-height:0">` +
        `<div data-text data-fit style="position:absolute;left:${left}%;width:${Math.abs(b - a)}%;bottom:calc(50% + 6px);text-align:center;font-weight:700;font-size:${f * 0.9}px;line-height:1.3;color:${PALE};padding:0 ${f * 0.2}px;box-sizing:border-box">${esc(m.label)}</div>` +
        `<div style="position:absolute;left:${left}%;width:${Math.abs(b - a)}%;top:50%;height:4px;margin-top:-2px;background:${ARROW};border-radius:2px"></div>` +
        `<div style="position:absolute;${right ? `left:${Math.max(a, b)}%` : `left:${Math.min(a, b)}%`};top:50%;margin:-9px 0 0 ${right ? "-14px" : "0"};width:0;height:0;border-top:9px solid transparent;border-bottom:9px solid transparent;${right ? `border-left:14px solid ${ARROW}` : `border-right:14px solid ${ARROW}`}"></div>` +
        `</div>`
      );
    })
    .join("");
  return frame(
    W,
    H,
    `<div style="position:absolute;inset:${f * 0.5}px;display:flex;flex-direction:column;gap:${f * 0.5}px"><div style="display:flex;flex:0 0 auto">${actors}</div>` +
      `<div style="position:relative;flex:1 1 0;min-height:0;display:flex;flex-direction:column;justify-content:space-around">${lifelines}${messages}</div></div>`,
  );
}
