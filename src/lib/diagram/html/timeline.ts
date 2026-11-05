import type { DiagramSpec } from "../spec";
import { ARROW, BORDERS, INK, PALE, PASTELS, SHADOW, esc, frame } from "./common";

type Timeline = Extract<DiagramSpec, { type: "timeline" }>;

// 年表：横長の枠なら横一列、それ以外は縦に並べる。時期は色つきの丸いラベル
export function buildTimeline(spec: Timeline, f: number, W: number, H: number): string {
  const n = spec.events.length;
  const pill = (when: string, k: number) =>
    `<div data-text style="display:block;text-align:center;background:${PASTELS[k]};color:${INK};font-weight:700;font-size:${f}px;line-height:1.3;padding:${f * 0.25}px ${f * 0.7}px;border-radius:999px;${SHADOW}white-space:nowrap;min-width:${f * 4.6}px;box-sizing:border-box">${esc(when)}</div>`;
  const dot = (k: number) =>
    `<div style="width:${f * 1.1}px;height:${f * 1.1}px;border-radius:50%;background:${PASTELS[k]};border:4px solid ${BORDERS[k]};${SHADOW}box-sizing:border-box"></div>`;
  const horizontal = W >= H * 1.5 && n <= 6;

  if (horizontal) {
    const cols = spec.events
      .map((e, i) => {
        const k = i % PASTELS.length;
        return (
          `<div style="flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:${f * 0.7}px">` +
          pill(e.when, k) +
          `<div style="position:relative;width:100%;height:${f * 1.1}px;display:flex;justify-content:center">${dot(k)}</div>` +
          `<div data-text data-fit style="font-weight:700;font-size:${f * 0.95}px;line-height:1.4;color:${PALE};text-align:center;padding:0 ${f * 0.3}px">${esc(e.label)}</div></div>`
        );
      })
      .join("");
    return frame(
      W,
      H,
      `<div style="position:absolute;inset:${f * 0.5}px;display:flex;align-items:flex-start;justify-content:center;flex-direction:column">` +
        `<div style="position:relative;display:flex;width:100%">` +
        `<div style="position:absolute;left:${f * 0.5}px;right:${f * 0.5}px;top:${f * 2.4}px;height:4px;background:${ARROW};border-radius:2px"></div>${cols}</div></div>`,
    );
  }

  const rows = spec.events
    .map((e, i) => {
      const k = i % PASTELS.length;
      return (
        `<div>${pill(e.when, k)}</div>` +
        `<div style="position:relative;display:flex;align-items:center;justify-content:center;align-self:stretch">` +
        `<div style="position:absolute;left:calc(50% - 2px);width:4px;top:${i === 0 ? "50%" : "-" + f * 1.8 + "px"};bottom:${i === n - 1 ? "50%" : "-" + f * 1.8 + "px"};background:${ARROW}"></div>` +
        `<div style="position:relative">${dot(k)}</div>` +
        `</div>` +
        `<div data-text data-fit style="font-weight:700;font-size:${f}px;line-height:1.4;color:${PALE}">${esc(e.label)}</div>`
      );
    })
    .join("");
  return frame(
    W,
    H,
    `<div style="position:absolute;inset:${f * 0.5}px;display:flex;align-items:center">` +
      `<div style="display:grid;grid-template-columns:max-content ${f * 1.6}px minmax(0,1fr);column-gap:${f * 0.4}px;row-gap:${f * 1.8}px;align-items:center;width:100%">${rows}</div></div>`,
  );
}
