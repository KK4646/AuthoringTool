"use client";

import { useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { motion } from "motion/react";
import { Plus, Triangle, X } from "lucide-react";

export type TextInput = { id: number; text: string };
// 中項目1つ分の入力欄。subs は小項目（任意）
export type SectionInput = TextInput & { subs: TextInput[] };

// 入力欄は純白の下地と少し濃い線にして、薄い青のカードの上ではっきり見せる（ユーザーの指示、2026-12-01）
const inputClass =
  "w-full border border-[var(--foreground)]/25 bg-white px-3 py-2 text-base font-medium outline-none transition-[border-color,box-shadow] duration-150 hover:border-[var(--accent)]/60 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20";
const iconButton =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-transparent text-[var(--muted)] transition-[transform,background-color,color,border-color] duration-150 hover:border-[var(--border)] hover:bg-[var(--accent)]/8 hover:text-[var(--foreground)] active:scale-90 disabled:pointer-events-none disabled:opacity-30";

/**
 * 構成（中項目・小項目）の入力欄。中項目は1つずつカードにし、小項目はカードの中に字下げして並べる。
 * ドラッグでの並べ替えは 2026-12-01 に廃止した（ユーザーの指示）
 */
export function OutlineEditor({
  sections,
  setSections,
  nextId,
}: {
  sections: SectionInput[];
  setSections: Dispatch<SetStateAction<SectionInput[]>>;
  nextId: MutableRefObject<number>;
}) {
  const update = (id: number, patch: (s: SectionInput) => SectionInput) =>
    setSections((list) => list.map((s) => (s.id === id ? patch(s) : s)));

  return (
    // 構成全体の幅を PC で 40rem までにする。カードの色が入力欄の右の空白まで伸びないよう、
    // 入力欄を半分に絞るのをやめ、カードそのものを狭くした（ユーザーの指摘、2026-12-01）
    <div className="@container flex flex-col gap-3 md:max-w-[40rem]">
          <div className="flex flex-col gap-3">
            {sections.map((s, i) => (
              <SectionCard
                key={s.id}
                section={s}
                index={i}
                removable={sections.length > 1}
                onText={(text) => update(s.id, (x) => ({ ...x, text }))}
                onRemove={() => setSections((list) => list.filter((x) => x.id !== s.id))}
                onSubs={(subs) => update(s.id, (x) => ({ ...x, subs: typeof subs === "function" ? subs(x.subs) : subs }))}
                nextId={nextId}
              />
            ))}
          </div>
      <button
        type="button"
        onClick={() => setSections((list) => [...list, { id: nextId.current++, text: "", subs: [] }])}
        className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[var(--border-strong)] py-3 text-base font-bold text-[var(--muted)] transition-[transform,background-color,border-color,color] duration-150 hover:border-[var(--accent)] hover:bg-[var(--accent)]/5 hover:text-[var(--accent)] active:scale-[0.99]"
      >
        <Plus size={16} aria-hidden />
        中項目を追加
      </button>
    </div>
  );
}

function SectionCard({
  section,
  index,
  removable,
  onText,
  onRemove,
  onSubs,
  nextId,
}: {
  section: SectionInput;
  index: number;
  removable: boolean;
  onText: (text: string) => void;
  onRemove: () => void;
  onSubs: (subs: TextInput[] | ((prev: TextInput[]) => TextInput[])) => void;
  nextId: MutableRefObject<number>;
}) {
  // 小項目の欄を開いているか（中項目ごとにトグルで開閉する。最初は開いておく）
  const [open, setOpen] = useState(true);

  return (
    // 中項目のカードは薄いテーマカラーの背景にし、白い「構成」の枠から浮き出るようにする（くっきり見せる。ユーザーの指示）
    <div className="animate-in fade-in slide-in-from-top-1 flex flex-col rounded-xl border border-[var(--accent)]/20 bg-[var(--accent)]/[0.06] p-3 duration-200">
      <div className="flex items-center gap-2">
        {/* 小項目の欄を開閉するトグル。中項目の左に置く（ユーザーの指示）。矢印だけで、小項目の数は出さない */}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={`中項目${index + 1}の小項目を${open ? "閉じる" : "開く"}`}
          // カーソルを乗せても四角の枠や背景は出さず、三角の色だけ変える。番号に近づけるため右の間を詰める（-mr-1.5）
          className="-mr-1.5 flex h-8 w-5 shrink-0 items-center justify-center text-[var(--muted)] transition-[transform,color] duration-150 hover:text-[var(--accent)] active:scale-90"
        >
          <Triangle size={10} fill="currentColor" aria-hidden className={`transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${open ? "rotate-180" : "rotate-90"}`} />
        </button>
        {/* 中項目の番号は丸で囲まず、2桁の大きめの数字にする（丸数字が続くと質素に見えるため。ユーザーの指摘、2026-12-01） */}
        <span className="w-9 shrink-0 text-center text-xl font-bold tabular-nums tracking-tight text-[var(--accent)]">
          {String(index + 1).padStart(2, "0")}
        </span>
        {/* 中項目の入力欄はカードの幅いっぱい（カードは構成全体の幅 40rem で止める） */}
        <div className="min-w-0 flex-1">
          <input className={`${inputClass} font-bold`} value={section.text} onChange={(e) => onText(e.target.value)} placeholder="中項目を入力" />
        </div>
        <button type="button" onClick={onRemove} disabled={!removable} aria-label={`中項目${index + 1}を取り除く`} className={iconButton}>
          <X size={18} aria-hidden />
        </button>
      </div>

      {/* 小項目はカードの中に字下げして並べる（左の線で、どの中項目の中か分かるようにする）。
          開閉は motion で高さ（auto まで）を動かす。閉じても中身は残す（入力中の内容を保つため） */}
      <motion.div
        initial={false}
        animate={open ? { height: "auto", opacity: 1 } : { height: 0, opacity: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="overflow-hidden"
        inert={!open}
      >
      {/* 閉じたときに隙間が残らないよう、中項目の行との間は内側の余白（pt-2）で取る */}
      <div className="pt-2">
      {/* 枠が狭い（24rem 未満）ときは字下げを小さくして、小項目の入力欄がつぶれないようにする。
          左の線は、中項目の番号の真下から伸ばす（トグル 1.25rem＋間 0.125rem＋番号の半分 1.125rem＝2.5rem）。
          小項目の番号と入力欄は線の内側から、中項目の文字より右（4.5rem あたり）から始める */}
      <div className="ml-2 flex flex-col gap-2 border-l-2 border-[var(--accent)]/25 pl-2 @min-[24rem]:ml-[calc(2.5rem-1px)] @min-[24rem]:pl-[2rem]">
            {section.subs.map((sub, j) => (
              <SubRow
                key={sub.id}
                sub={sub}
                label={`${index + 1}-${j + 1}`}
                onText={(text) => onSubs((subs) => subs.map((x) => (x.id === sub.id ? { ...x, text } : x)))}
                onRemove={() => onSubs((subs) => subs.filter((x) => x.id !== sub.id))}
              />
            ))}
        <button
          type="button"
          onClick={() => onSubs((subs) => [...subs, { id: nextId.current++, text: "" }])}
          className="flex w-fit items-center gap-1 rounded-md border border-[var(--border)] px-3 py-1.5 text-sm font-bold text-[var(--muted)] transition-[transform,background-color,border-color,color] duration-150 hover:border-[var(--accent)] hover:bg-[var(--accent)]/8 hover:text-[var(--accent)] active:scale-95"
        >
          <Plus size={14} aria-hidden />
          小項目
        </button>
      </div>
      </div>
      </motion.div>
    </div>
  );
}

function SubRow({ sub, label, onText, onRemove }: { sub: TextInput; label: string; onText: (text: string) => void; onRemove: () => void }) {
  return (
    <div className="animate-in fade-in slide-in-from-top-1 flex items-center gap-2 rounded-lg duration-200">
      {/* 小項目の番号は中項目（text-lg・太字・テーマカラー）より一段控えめに、本文と同じ大きさの太字にする */}
      <span className="-mr-1 w-8 shrink-0 text-base font-bold tabular-nums text-[var(--accent)]/80">{label}</span>
      {/* 小項目の入力欄もカードの幅いっぱい */}
      <div className="min-w-0 flex-1">
        <input className={inputClass} value={sub.text} onChange={(e) => onText(e.target.value)} placeholder="小項目を入力" />
      </div>
      <button type="button" onClick={onRemove} aria-label={`小項目${label}を取り除く`} className={`${iconButton} h-7 w-7`}>
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
