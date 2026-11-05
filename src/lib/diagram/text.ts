// 文字の幅の見積もり。画面ごとの書体の差があっても枠から出ないよう、少し広めに見積もる（全角 1.02、半角 0.62）。
// 実際の幅を測らないので、サーバーでもブラウザでも同じ結果になる

export function charWidth(ch: string, size: number): number {
  return (ch.charCodeAt(0) < 0x2000 ? 0.62 : 1.02) * size;
}

export function textWidth(text: string, size: number): number {
  return [...text].reduce((n, ch) => n + charWidth(ch, size), 0);
}

// 最も長い半角の単語の幅（単語の途中では折り返さないため、これより狭くはしない）
function longestWord(text: string, size: number): number {
  return Math.max(0, ...(text.match(/[\x21-\x7e]+/g) ?? []).map((w) => textWidth(w, size)));
}

function wrapOnce(text: string, maxW: number, size: number): string[] {
  const lines: string[] = [];
  let line = "";
  let lineW = 0;
  let lastSpace = -1;
  for (const ch of text) {
    const w = charWidth(ch, size);
    if (line && lineW + w > maxW) {
      if (lastSpace > 0 && ch !== " ") {
        const head = line.slice(0, lastSpace);
        const tail = line.slice(lastSpace + 1);
        lines.push(head);
        line = tail;
        lineW = textWidth(tail, size);
      } else {
        lines.push(line);
        line = "";
        lineW = 0;
      }
      lastSpace = -1;
    }
    if (ch === " " && !line) continue;
    if (ch === " ") lastSpace = line.length;
    line += ch;
    lineW += w;
  }
  if (line) lines.push(line);
  return lines;
}

// 幅 maxW に収まるよう折り返す。全角は文字の間で、半角は空白で折る（単語の途中では折らない）。
// 行数が決まったら、その行数のまま幅をできるだけ狭めて、行の長さをそろえる（最後の行に1文字だけ残らないように）。
// maxLines を超えるなら null
export function wrapText(text: string, maxW: number, size: number, maxLines = 4): string[] | null {
  const limit = Math.max(maxW, longestWord(text, size));
  const first = wrapOnce(text, limit, size);
  if (first.length > maxLines) return null;
  if (first.length === 1) return first;
  let lo = Math.max(longestWord(text, size), maxLineWidth(first, size) / 2);
  let hi = limit;
  let best = first;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    const tried = wrapOnce(text, mid, size);
    if (tried.length <= first.length) {
      best = tried;
      hi = mid;
    } else lo = mid;
  }
  return best;
}

export const maxLineWidth = (lines: string[], size: number): number =>
  Math.max(0, ...lines.map((l) => textWidth(l, size)));
