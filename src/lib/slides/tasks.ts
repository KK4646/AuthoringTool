import type { Section, Subsection, Task } from "@/lib/slides/types";

// まとめ課題（中項目ごとのコードの穴埋め）の部品。AI の呼び出しは research.ts、ノートは notebook.ts

// 空欄の印。____①____ の形（①〜⑤）
export const BLANK_PATTERN = /____[①②③④⑤]____/g;

export const blankCount = (code: string): number => (code.match(BLANK_PATTERN) ?? []).length;

// 中項目の中にあるテストプログラム（コードのみ・コードの置き方のコード）。まとめ課題の元にする
export function sectionCodes(section: Section): { heading: string; code: string }[] {
  const slides: Subsection[] = section.subsections ?? [];
  return slides.flatMap((s) =>
    (s.layout === "code-only" || s.layout === "code") && s.code?.trim() && s.role !== "result"
      ? [{ heading: s.heading, code: s.code }]
      : [],
  );
}

// AI の返した課題を確かめる。空欄が1〜3つ無い・答えが空なら課題にしない（壊れた課題を出さないため）
export function normalizeTask(raw: { prompt: string; code: string; answer: string }): Task | null {
  const prompt = raw.prompt.trim();
  const code = raw.code.replace(/^\n+|\n+$/g, "").trimEnd();
  const answer = raw.answer.replace(/^\n+|\n+$/g, "").trimEnd();
  const blanks = blankCount(code);
  if (!prompt || !answer || blanks < 1 || blanks > 3) return null;
  // 空欄が答えにそのまま残っていたら、答えとして使えない
  if (blankCount(answer) > 0) return null;
  return { prompt, code, answer };
}

// 課題のあるスライドの並びで何番目の課題か（1から）
export function taskNumber(sections: Section[], index: number): number {
  return sections.slice(0, index + 1).filter((s) => s.task).length;
}
