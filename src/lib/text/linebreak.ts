// 日本語まじりの文を折り返す位置を決める。読みやすさのため、次の場所では折り返さない:
// - 単語の途中（辞書で単語に分け、単語は切らない。長すぎて1行に入らない単語だけ文字で切る）
// - 開き括弧「（「『【(」の直後、閉じ括弧・句読点・小さい仮名・長音の直前（行頭・行末の禁則）
// - 数字や英字と、続く単位（年・月・件・% など）の間
// - 1行に収まる長さの括弧の中（括弧の中身は、できれば切らずに1まとまりで次の行へ送る）
// 戻り値は、2行目以降が始まる文字の位置（0 始まり）。幅の測り方は呼び出し側が決める（widthOf）

const OPEN = new Set([..."（「『【〔［｛〈《“‘([{<"]);
const CLOSE = new Set([..."、。，．）」』】〕］｝〉》”’)]}>,.!?:;！？：；・％%ー…ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ"]);
const UNIT = new Set([..."年月日時分秒円件人個台本枚点倍回%％"]);
const ASCII_WORD = /[A-Za-z0-9_]/;
const DIGIT_OR_LATIN = /[A-Za-z0-9]/;
const MATCH: Record<string, string> = { "（": "）", "「": "」", "『": "』", "【": "】", "〔": "〕", "［": "］", "｛": "｝", "〈": "〉", "《": "》", "(": ")", "[": "]", "{": "}" };

let segmenter: Intl.Segmenter | null | undefined;
function words(text: string): string[] {
  if (segmenter === undefined) {
    try {
      segmenter = new Intl.Segmenter("ja", { granularity: "word" });
    } catch {
      segmenter = null;
    }
  }
  // 辞書が使えない環境では、1文字ずつ（禁則だけで折り返す）
  return segmenter ? [...segmenter.segment(text)].map((s) => s.segment) : [...text];
}

// prev の末尾と next の先頭の間で、折り返してよいか
function canBreak(prev: string, next: string): boolean {
  const a = prev.slice(-1);
  const b = next.slice(0, 1);
  if (!a || !b) return true;
  if (a === " " || a === "　") return true; // 空白のあとは折り返してよい
  if (OPEN.has(a)) return false;
  if (CLOSE.has(b)) return false;
  if (ASCII_WORD.test(a) && ASCII_WORD.test(b)) return false;
  if (DIGIT_OR_LATIN.test(a) && UNIT.has(b)) return false;
  return true;
}

type Unit = { text: string; start: number };

// 単語に分け、括弧で囲まれた部分は（1行に収まるなら）1つのまとまりにする
function toUnits(text: string, maxW: number, widthOf: (s: string) => number): Unit[] {
  const segs: Unit[] = [];
  let pos = 0;
  for (const w of words(text)) {
    segs.push({ text: w, start: pos });
    pos += w.length;
  }
  const units: Unit[] = [];
  for (let i = 0; i < segs.length; i++) {
    const open = segs[i].text;
    const close = open.length === 1 ? MATCH[open] : undefined;
    if (close) {
      for (let j = i + 1; j < Math.min(segs.length, i + 40); j++) {
        if (segs[j].text === close) {
          const group = segs.slice(i, j + 1).map((s) => s.text).join("");
          if (widthOf(group) <= maxW) {
            units.push({ text: group, start: segs[i].start });
            i = j;
          }
          break;
        }
      }
      if (units.length && units[units.length - 1].start === segs[i].start) continue;
    }
    units.push(segs[i]);
  }
  return units;
}

export function breakOffsets(text: string, maxW: number, widthOf: (s: string) => number): number[] {
  const breaks: number[] = [];
  let line: Unit[] = []; // 今の行に入れた部品
  const textOf = (units: Unit[]) => units.map((u) => u.text).join("");

  for (const unit of toUnits(text, maxW, widthOf)) {
    // 1行に入らない長い単語は、文字ごとに分けて詰める
    const pieces: Unit[] =
      widthOf(unit.text) > maxW ? [...unit.text].map((ch, k) => ({ text: ch, start: unit.start + k })) : [unit];
    for (const piece of pieces) {
      // 入りきらないあいだ、折り返す位置を探す
      while (line.length > 0 && widthOf(textOf(line) + piece.text) > maxW) {
        const prev = line[line.length - 1].text;
        if (canBreak(prev, piece.text)) {
          breaks.push(piece.start);
          line = [];
          break;
        }
        // 閉じ括弧・句読点は、少しはみ出しても前の行にぶら下げる
        if (CLOSE.has(piece.text.slice(0, 1)) && widthOf(textOf(line) + piece.text) <= maxW * 1.12) break;
        // 折り返せない位置なので、手前の折り返してよい位置まで戻って、そこから次の行にする
        let k = line.length - 1;
        while (k >= 1 && !canBreak(line[k - 1].text, line[k].text)) k--;
        if (k < 1) {
          breaks.push(piece.start);
          line = [];
          break;
        }
        breaks.push(line[k].start);
        line = line.slice(k);
      }
      line.push(piece);
    }
  }
  // 折り返しが空白の直後なら、次の行は空白の後から始める
  return breaks
    .filter((o) => o > 0 && o < text.length)
    .map((o) => {
      while (text[o] === " " || text[o] === "　") o++;
      return o;
    });
}

// 折り返した行の文字列にする（テストと図解で使う）
export function wrapLines(text: string, maxW: number, widthOf: (s: string) => number): string[] {
  const offsets = breakOffsets(text, maxW, widthOf);
  const lines: string[] = [];
  let last = 0;
  for (const o of offsets) {
    lines.push(text.slice(last, o).trimEnd());
    last = o;
  }
  lines.push(text.slice(last).trimEnd());
  return lines;
}
