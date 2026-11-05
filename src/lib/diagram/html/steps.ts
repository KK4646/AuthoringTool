import type { DiagramSpec } from "../spec";
import { INK, PALE, esc, frame } from "./common";

type Steps = Extract<DiagramSpec, { type: "steps" }>;

// 1つの図は同じ色相（青）の濃淡で統一する（参考にしたデザインの多くがそうなっているため）。段が進むほど少し濃くする
const TINTS = ["#DCE8FA", "#C9DCF7", "#B5CEF3", "#9FBEEC", "#89AEE5"];
const EDGE = "#7FA0DA";

const two = (i: number) => String(i + 1).padStart(2, "0");

// 段階の図。横長の枠なら「STEP 01」と書いた矢じり形の帯を横に並べ、その下に項目名と説明を置く。
// それ以外は、番号の丸を縦の線でつなぎ、右に項目名と説明を置く
export function buildSteps(spec: Steps, f: number, W: number, H: number): string {
  const n = spec.steps.length;
  const horizontal = W >= H * 1.4 && n <= 4;

  if (horizontal) {
    const tip = Math.round(f * 1.6);
    const chevrons = spec.steps
      .map((_, i) => {
        const first = i === 0;
        const last = i === n - 1;
        const poly = `polygon(0 0, calc(100% - ${tip}px) 0, 100% 50%, calc(100% - ${tip}px) 100%, 0 100%${first ? "" : `, ${tip}px 50%`})`;
        return (
          `<div style="flex:1 1 0;min-width:0;margin-left:${first ? 0 : -Math.round(tip * 0.55)}px;height:${f * 4.2}px;background:${TINTS[i % TINTS.length]};clip-path:${poly};` +
          `display:flex;flex-direction:column;align-items:center;justify-content:center;color:${INK};${last ? "" : ""}">` +
          `<div style="font-size:${f * 0.7}px;font-weight:700;letter-spacing:.12em;line-height:1">STEP</div>` +
          `<div style="font-size:${f * 1.9}px;font-weight:700;line-height:1.05">${two(i)}</div></div>`
        );
      })
      .join("");
    const columns = spec.steps
      .map(
        (s) =>
          `<div data-fit style="flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:${f * 0.4}px;padding:0 ${f * 0.8}px">` +
          `<div data-text style="font-weight:700;font-size:${f * 1.15}px;line-height:1.3;color:${PALE}">${esc(s.title)}</div>` +
          (s.text ? `<div data-text style="font-size:${f * 0.9}px;line-height:1.5;color:${PALE}">${esc(s.text)}</div>` : "") +
          `</div>`,
      )
      .join("");
    return frame(
      W,
      H,
      `<div style="position:absolute;inset:${f * 0.5}px;display:flex;flex-direction:column;justify-content:center;gap:${f * 1.1}px">` +
        `<div style="display:flex;flex-direction:row">${chevrons}</div><div style="display:flex;flex-direction:row">${columns}</div></div>`,
    );
  }

  // 縦：番号の丸と縦の線、右に項目名と説明。どの行も同じ高さにする
  const circle = f * 2.6;
  const rows = spec.steps
    .map((s, i) => {
      const lineTop = i === 0 ? "50%" : "0";
      const lineBottom = i === n - 1 ? "50%" : "0";
      return (
        `<div style="flex:1 1 0;min-height:0;display:flex;flex-direction:row;align-items:center;gap:${f * 1.1}px">` +
        `<div style="position:relative;flex:0 0 ${circle}px;align-self:stretch;display:flex;align-items:center;justify-content:center">` +
        `<div style="position:absolute;left:calc(50% - 2px);width:4px;top:${lineTop};bottom:${lineBottom};background:${EDGE}"></div>` +
        `<div style="position:relative;width:${circle}px;height:${circle}px;border-radius:50%;background:${TINTS[i % TINTS.length]};border:4px solid ${EDGE};box-sizing:border-box;display:flex;align-items:center;justify-content:center;color:${INK};font-weight:700;font-size:${f * 1.15}px">${two(i)}</div></div>` +
        `<div data-fit style="flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:${f * 0.3}px">` +
        `<div data-text style="font-weight:700;font-size:${f * 1.15}px;line-height:1.3;color:${PALE}">${esc(s.title)}</div>` +
        (s.text ? `<div data-text style="font-size:${f * 0.9}px;line-height:1.45;color:${PALE}">${esc(s.text)}</div>` : "") +
        `</div></div>`
      );
    })
    .join("");
  return frame(W, H, `<div style="position:absolute;inset:${f * 0.5}px;display:flex;flex-direction:column">${rows}</div>`);
}

