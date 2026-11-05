import { splitRuns, stripMarks, type TextRun } from "@/lib/slides/emphasis";
import { breakOffsets } from "@/lib/text/linebreak";

// スライドの文字の折り返し。枠まかせにせず、読みやすい位置（text/linebreak.ts の決まり）で自分で折り返す。
// 見積もりは実際より少し広めなので、枠の中で勝手に折り返されて端数の行ができることはない

// 1行の文字の幅（インチ）。全角は文字の大きさの1.05倍、半角は0.6倍
export function widthIn(text: string, fontSize: number): number {
  const em = [...text].reduce((n, ch) => n + (ch.charCodeAt(0) < 0x2000 ? 0.6 : 1.05), 0);
  return (em * fontSize) / 72;
}

// 色の印を除いた文字での、2行目以降の先頭の位置
export function breaksOf(text: string, availIn: number, fontSize: number): number[] {
  const plain = stripMarks(text);
  if (plain.includes("\n") || availIn <= 0) return [];
  return breakOffsets(plain, availIn, (s) => widthIn(s, fontSize));
}

// 折り返した行数
export function rowsOf(text: string, availIn: number, fontSize: number): number {
  return breaksOf(text, availIn, fontSize).length + 1;
}

// 色ごとの区切りを、折り返しの位置でさらに分ける。br が付いた区切りの前で改行する
export type BrokenRun = TextRun & { br?: boolean };
export function splitRunsAt(text: string, breaks: number[]): BrokenRun[] {
  if (breaks.length === 0) return splitRuns(text);
  const out: BrokenRun[] = [];
  const marks = new Set(breaks);
  let pos = 0;
  for (const run of splitRuns(text)) {
    let piece = "";
    let pendingBr = false;
    for (const ch of run.text) {
      if (marks.has(pos) && pos > 0) {
        if (piece) out.push({ ...run, text: piece, ...(pendingBr ? { br: true } : {}) });
        piece = "";
        pendingBr = true;
      }
      piece += ch;
      pos += ch.length;
    }
    if (piece) out.push({ ...run, text: piece, ...(pendingBr ? { br: true } : {}) });
    else if (pendingBr) out.push({ ...run, text: "", br: true });
  }
  return out;
}
