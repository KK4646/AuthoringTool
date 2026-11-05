import type { DiagramSpec } from "../spec";
import { BORDERS, INK, PALE, esc, frame } from "./common";

type Venn = Extract<DiagramSpec, { type: "venn" }>;

const FILLS = ["rgba(127,198,218,.45)", "rgba(143,209,181,.45)", "rgba(230,181,138,.45)"];

// ベン図：2〜3個の円を重ね、集合の名前は円の重ならない側に、重なりの言葉は重なりの真ん中に置く
export function buildVenn(spec: Venn, f: number, W: number, H: number): string {
  const n = spec.sets.length;
  const pad = f * 1.2;
  const k = n === 2 ? 0.62 : 0.58; // 中心から円の中心までの距離（半径に対する割合）
  // 円の半径は、全体（外接する四角）が枠に収まる大きさ
  const r =
    n === 2
      ? Math.min((H - pad * 2) / 2, (W - pad * 2) / (2 + 2 * k))
      : Math.min((H - pad * 2) / (2 + 1.75 * k), (W - pad * 2) / (2 + 2.1 * k));
  const d = r * k;
  // 全体が枠の真ん中に来るよう、上下の偏りを直す
  const cx = W / 2;
  const cy = n === 2 ? H / 2 : H / 2 - (-1.05 * d + 0.7 * d) / 2;
  const centers =
    n === 2
      ? [[cx - d, cy], [cx + d, cy]]
      : [[cx, cy - d * 1.05], [cx - d * 1.05, cy + d * 0.7], [cx + d * 1.05, cy + d * 0.7]];
  // 名前の位置：全体の中心から円の中心の向きへ、さらに外へ
  const label = (i: number) => {
    const [x, y] = centers[i];
    const vx = x - cx;
    const vy = y - cy;
    const len = Math.hypot(vx, vy) || 1;
    return [x + (vx / len) * r * 0.42, y + (vy / len) * r * 0.42];
  };
  const circles = centers
    .map(([x, y], i) => `<div style="position:absolute;left:${x - r}px;top:${y - r}px;width:${r * 2}px;height:${r * 2}px;border-radius:50%;background:${FILLS[i]};border:4px solid ${BORDERS[[7, 1, 2][i] ?? 0]};box-sizing:border-box"></div>`)
    .join("");
  const names = spec.sets
    .map((s, i) => {
      const [x, y] = label(i);
      return `<div data-text style="position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-50%);max-width:${r * 0.95}px;text-align:center;font-weight:700;font-size:${f * 1.2}px;line-height:1.3;color:${PALE}">${esc(s)}</div>`;
    })
    .join("");
  const overlap = spec.overlap
    ? `<div data-text style="position:absolute;left:${cx}px;top:${n === 2 ? cy : cy + d * 0.12}px;transform:translate(-50%,-50%);max-width:${r * 0.5}px;text-align:center;font-weight:700;font-size:${f * 1.0}px;line-height:1.3;color:${INK};background:#F5F7FB;border-radius:999px;padding:${f * 0.15}px ${f * 0.6}px">${esc(spec.overlap)}</div>`
    : "";
  return frame(W, H, circles + names + overlap);
}
