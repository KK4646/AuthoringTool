import type { DiagramSpec } from "../spec";
import { ARROW, BORDERS, PALE, PASTELS, esc, frame, hit, rectOf, type Built, type Rect } from "./common";

type Quadrant = Extract<DiagramSpec, { type: "quadrant" }>;

// 4象限：区画は薄い色、点は割合で置く。点の名前は、点の右・左・下・上の順に、重ならず枠に収まる場所を実際に測って選ぶ
export function buildQuadrant(spec: Quadrant, f: number, W: number, H: number): Built {
  const fs = f * 0.9;
  const dot = f * 0.9;
  const tints = [["#7FC6DA", 0.1], ["#8FD1B5", 0.22], ["#B4BECE", 0.06], ["#E6B58A", 0.12]] as const;
  const axis = (text: string, extra = "") =>
    `<div data-text data-fit style="font-weight:700;font-size:${fs}px;line-height:1.3;color:${PALE};${extra}">${esc(text)}</div>`;
  const points = spec.points
    .map((p, i) => {
      const k = i % PASTELS.length;
      return (
        `<div data-dot style="position:absolute;left:${p.x * 100}%;bottom:${p.y * 100}%;width:${dot}px;height:${dot}px;margin:0 0 ${-dot / 2}px ${-dot / 2}px;border-radius:50%;background:${PASTELS[k]};border:3px solid ${BORDERS[k]};box-sizing:border-box;box-shadow:0 3px 8px rgba(11,20,38,.5)"></div>` +
        `<div data-text data-label="${i}" style="position:absolute;left:0;top:0;width:max-content;max-width:${f * 7}px;font-weight:700;font-size:${fs}px;line-height:1.3;color:${PALE}">${esc(p.label)}</div>`
      );
    })
    .join("");
  const html = frame(
    W,
    H,
    `<div style="position:absolute;inset:${f * 0.6}px;display:grid;grid-template-columns:max-content minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;column-gap:${f * 0.5}px;row-gap:${f * 0.4}px">` +
      `<div style="display:flex;flex-direction:column;justify-content:space-between;align-items:flex-end;text-align:right;max-width:${f * 7}px">${axis(spec.yAxis[1])}${axis(spec.yAxis[0])}</div>` +
      `<div data-plot style="position:relative;border:2px solid ${ARROW};border-radius:14px;overflow:hidden;background:#2D4472">` +
      `<div style="position:absolute;inset:0;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr">` +
      [0, 1, 2, 3].map((q) => `<div style="background:${tints[q][0]};opacity:${tints[q][1]}"></div>`).join("") +
      `</div>` +
      `<div style="position:absolute;left:50%;top:0;bottom:0;border-left:2px dashed #5B76A8"></div><div style="position:absolute;top:50%;left:0;right:0;border-top:2px dashed #5B76A8"></div>` +
      `${points}</div>` +
      `<div></div><div style="display:flex;justify-content:space-between">${axis(spec.xAxis[0])}${axis(spec.xAxis[1])}</div></div>`,
  );
  const adjust = (root: HTMLElement): number | false => {
    const plot = root.querySelector<HTMLElement>("[data-plot]");
    if (!plot) return false;
    const plotRect = rectOf(plot);
    const taken: Rect[] = [...root.querySelectorAll("[data-dot]")].map(rectOf);
    for (const label of root.querySelectorAll<HTMLElement>("[data-label]")) {
      const i = Number(label.dataset.label);
      const dotEl = root.querySelectorAll("[data-dot]")[i];
      const d = rectOf(dotEl);
      const { width: w, height: h } = label.getBoundingClientRect();
      const g = f * 0.3;
      const cx = (d.left + d.right) / 2;
      const cy = (d.top + d.bottom) / 2;
      const r = dot / 2;
      const candidates: Rect[] = [
        { left: cx + r + g, top: cy - h / 2, right: cx + r + g + w, bottom: cy + h / 2 },
        { left: cx - r - g - w, top: cy - h / 2, right: cx - r - g, bottom: cy + h / 2 },
        { left: cx - w / 2, top: cy + r + g, right: cx + w / 2, bottom: cy + r + g + h },
        { left: cx - w / 2, top: cy - r - g - h, right: cx + w / 2, bottom: cy - r - g },
      ];
      const ok = candidates.find(
        (c) => c.left >= plotRect.left + 3 && c.top >= plotRect.top + 3 && c.right <= plotRect.right - 3 && c.bottom <= plotRect.bottom - 3 && !taken.some((t, j) => j !== i && hit(c, t)),
      );
      if (!ok) return false;
      taken.push(ok);
      label.style.left = `${ok.left - plotRect.left}px`;
      label.style.top = `${ok.top - plotRect.top}px`;
    }
    return f;
  };
  return { html, adjust };
}
