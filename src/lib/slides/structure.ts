import type { Section } from "./types";

// 本文スライド1枚の場所。j が無ければ小項目のない中項目 i そのもの（render.ts の source と同じ）
export type SlidePos = { i: number; j?: number };

// 本文スライドの総数。小項目のある中項目は小項目の数、無ければ1枚
function bodyCount(sections: Section[]): number {
  return sections.reduce((n, s) => n + Math.max((s.subsections ?? []).length, 1), 0);
}

// 並べ替えられるか（同じ階層の中で、動かす先があるか）
export function canMove(sections: Section[], pos: SlidePos, dir: -1 | 1): boolean {
  const length = pos.j === undefined ? sections.length : (sections[pos.i].subsections ?? []).length;
  const index = pos.j ?? pos.i;
  return index + dir >= 0 && index + dir < length;
}

// 1つ前・後ろと入れ替える。小項目は同じ中項目の中だけ、小項目のない中項目は中項目どうしで動かす
export function moveSlide(sections: Section[], pos: SlidePos, dir: -1 | 1): Section[] {
  if (!canMove(sections, pos, dir)) return sections;
  const swap = <T>(list: T[], a: number, b: number) => {
    const next = [...list];
    [next[a], next[b]] = [next[b], next[a]];
    return next;
  };
  if (pos.j === undefined) return swap(sections, pos.i, pos.i + dir);
  return sections.map((s, si) =>
    si === pos.i ? { ...s, subsections: swap(s.subsections ?? [], pos.j!, pos.j! + dir) } : s,
  );
}

// 直後に同じ内容のコピーを入れる。見出しは変えない（手で直せる）
export function duplicateSlide(sections: Section[], pos: SlidePos): Section[] {
  const copy = <T>(list: T[], at: number) => [...list.slice(0, at + 1), structuredClone(list[at]), ...list.slice(at + 1)];
  if (pos.j === undefined) return copy(sections, pos.i);
  return sections.map((s, si) => (si === pos.i ? { ...s, subsections: copy(s.subsections ?? [], pos.j!) } : s));
}

// 本文スライドが1枚しか無いときは消せない。中項目の最後の小項目を消したら、区切りだけが残らないよう中項目ごと消す
export function canRemove(sections: Section[]): boolean {
  return bodyCount(sections) > 1;
}

export function removeSlide(sections: Section[], pos: SlidePos): Section[] {
  if (!canRemove(sections)) return sections;
  const without = <T>(list: T[], at: number) => list.filter((_, k) => k !== at);
  if (pos.j === undefined) return without(sections, pos.i);
  const subsections = without(sections[pos.i].subsections ?? [], pos.j);
  if (subsections.length === 0) return without(sections, pos.i);
  return sections.map((s, si) => (si === pos.i ? { ...s, subsections } : s));
}
