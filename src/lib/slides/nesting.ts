// 箇条書きの入れ子（見出し行の下にぶら下がる説明行）。保存の形は今までどおり文字列の並びのまま、
// 説明行だけ行頭にタブを1つ付けて区別する（列は足さない。古い履歴はタブが無いので平らな箇条書きとして読める）。
// 画面に出す・pptx に書く・編集で読み戻すときは、必ずこの部品を通す

const SUB = "\t";

// 説明行（見出し行の下にぶら下がる行）か
export const isSub = (line: string): boolean => line.startsWith(SUB);

// 行頭の印を外した文字
export const lineText = (line: string): string => (isSub(line) ? line.slice(SUB.length) : line);

// 文字に段を付ける（level 1 が説明行）
export const withLevel = (text: string, level: number): string => (level > 0 ? SUB + text : text);

// 入れ子の行を1つでも含むか
export const hasNesting = (lines: string[]): boolean => lines.some(isSub);

// 見出し行と、その下の説明行を並べて1つの並びにする。空の行は落とす
export function nestLines(items: { heading: string; details: string[] }[]): string[] {
  return items.flatMap(({ heading, details }) => {
    const h = heading.trim();
    if (!h) return [];
    return [h, ...details.map((d) => d.trim()).filter(Boolean).map((d) => withLevel(d, 1))];
  });
}

// 説明行の文字の大きさ（見出し行より4pt小さく。参考資料は見出し行28・説明行24、2026-12-09）。pptx とプレビューで同じにする
export const subFontSize = (size: number): number => Math.max(size - 4, 9);

// 見出し行は、画面と pptx に出すときだけ最後に「：」を付ける（保存する文字には付けない。参考資料に合わせる、2026-12-09）
export const withColon = (line: string, nested: boolean): string => {
  const text = lineText(line);
  return nested && !isSub(line) && text && !/[：:]$/.test(text) ? `${text}：` : text;
};

// 行 i の下の空き（pt）。見出し行はすぐ下の説明行に寄せ、1組が終わるところで大きく空ける
export function paragraphGap(lines: string[], i: number): number {
  const nextSub = i + 1 < lines.length && isSub(lines[i + 1]);
  if (!isSub(lines[i])) return nextSub ? 2 : 8;
  return nextSub ? 3 : 10;
}
