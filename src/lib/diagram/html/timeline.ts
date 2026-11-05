import type { DiagramSpec } from "../spec";
import { ARROW, BORDERS, INK, PALE, PASTELS, SHADOW, esc, frame } from "./common";

type Timeline = Extract<DiagramSpec, { type: "timeline" }>;

// 年表：横長の枠なら横一列、それ以外は縦に並べる。時期は色つきの丸いラベル、項目名の下に小さく詳細を添える
export function buildTimeline(spec: Timeline, f: number, W: number, H: number): string {
  const n = spec.events.length;
  const pill = (when: string, k: number) =>
    `<div data-text style="display:block;text-align:center;background:${PASTELS[k]};color:${INK};font-weight:700;font-size:${f}px;line-height:1.3;padding:${f * 0.25}px ${f * 0.7}px;border-radius:999px;${SHADOW}white-space:nowrap;min-width:${f * 4.6}px;box-sizing:border-box">${esc(when)}</div>`;
  const mark = (i: number, k: number) =>
    `<div style="position:relative;width:${f * 1.9}px;height:${f * 1.9}px;border-radius:50%;background:${PASTELS[k]};border:4px solid ${BORDERS[k]};${SHADOW}box-sizing:border-box;display:flex;align-items:center;justify-content:center;color:${INK};font-weight:700;font-size:${f * 0.95}px">${i + 1}</div>`;
  const body = (e: Timeline["events"][number], center: boolean) =>
    `<div data-text data-fit style="font-weight:700;font-size:${f}px;line-height:1.35;color:${PALE};${center ? "text-align:center;" : ""}">${esc(e.label)}</div>` +
    (e.detail ? `<div data-text style="font-size:${f * 0.82}px;line-height:1.45;color:#C9D6EC;${center ? "text-align:center;" : ""}">${esc(e.detail)}</div>` : "");
  const horizontal = W >= H * 1.5 && n <= 6;

  if (horizontal) {
    const cols = spec.events
      .map((e, i) => {
        const k = i % PASTELS.length;
        return (
          `<div data-fit style="flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:${f * 0.6}px;padding:0 ${f * 0.3}px">` +
          pill(e.when, k) +
          `<div style="height:${f * 1.9}px;display:flex;justify-content:center;align-items:center">${mark(i, k)}</div>` +
          `<div style="display:flex;flex-direction:column;gap:${f * 0.3}px">${body(e, true)}</div></div>`
        );
      })
      .join("");
    return frame(
      W,
      H,
      `<div style="position:absolute;inset:${f * 0.5}px;display:flex;flex-direction:column;justify-content:center">` +
        `<div style="position:relative;display:flex;width:100%;align-items:flex-start">` +
        `<div style="position:absolute;left:${f * 0.5}px;right:${f * 0.5}px;top:${f * 2.3 + f * 0.95 - 2}px;height:4px;background:${ARROW};border-radius:2px"></div>${cols}</div></div>`,
    );
  }

  // 縦：左に時期、真ん中に番号の丸と縦の線、右に項目名と詳細。どの行も同じ高さにする
  const rows = spec.events
    .map((e, i) => {
      const k = i % PASTELS.length;
      return (
        `<div style="flex:1 1 0;min-height:0;display:grid;grid-template-columns:max-content ${f * 2.2}px minmax(0,1fr);column-gap:${f * 0.5}px;align-items:center">` +
        `<div>${pill(e.when, k)}</div>` +
        `<div style="position:relative;align-self:stretch;display:flex;align-items:center;justify-content:center">` +
        `<div style="position:absolute;left:calc(50% - 2px);width:4px;top:${i === 0 ? "50%" : "0"};bottom:${i === n - 1 ? "50%" : "0"};background:${ARROW}"></div>` +
        `<div style="position:relative">${mark(i, k)}</div></div>` +
        `<div data-fit style="display:flex;flex-direction:column;gap:${f * 0.2}px">${body(e, false)}</div></div>`
      );
    })
    .join("");
  return frame(W, H, `<div style="position:absolute;inset:${f * 0.5}px;display:flex;flex-direction:column">${rows}</div>`);
}
