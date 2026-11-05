import { wrapLines } from "../text/linebreak";

// 文字の幅の見積もり。画面ごとの書体の差があっても枠から出ないよう、少し広めに見積もる（全角 1.02、半角 0.62）。
// 実際の幅を測らないので、サーバーでもブラウザでも同じ結果になる

export function charWidth(ch: string, size: number): number {
  return (ch.charCodeAt(0) < 0x2000 ? 0.62 : 1.02) * size;
}

export function textWidth(text: string, size: number): number {
  return [...text].reduce((n, ch) => n + charWidth(ch, size), 0);
}

// 幅 maxW に収まるよう折り返す（折り返す位置は text/linebreak.ts の決まりに従う）。
// 行数が決まったら、その行数のまま幅をできるだけ狭めて、行の長さをそろえる。maxLines を超えるなら null
export function wrapText(text: string, maxW: number, size: number, maxLines = 4): string[] | null {
  const widthOf = (s: string) => textWidth(s, size);
  const first = wrapLines(text, maxW, widthOf);
  if (first.length > maxLines) return null;
  if (first.length === 1) return first;
  let lo = maxLineWidth(first, size) / 2;
  let hi = maxW;
  let best = first;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    const tried = wrapLines(text, mid, widthOf);
    // 行数を増やさず、1行が元より長くならず、1文字だけの行（行頭の禁則で残った端数）を作らない
    if (tried.length <= first.length && !tried.some((l, i) => i > 0 && [...l].length === 1 && tried.length > 1)) {
      best = tried;
      hi = mid;
    } else lo = mid;
  }
  return best;
}

export const maxLineWidth = (lines: string[], size: number): number =>
  Math.max(0, ...lines.map((l) => textWidth(l, size)));
