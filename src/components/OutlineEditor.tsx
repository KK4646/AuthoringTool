"use client";

import { useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { motion } from "motion/react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, GripVertical, Plus, X } from "lucide-react";

export type TextInput = { id: number; text: string };
// 中項目1つ分の入力欄。subs は小項目（任意）
export type SectionInput = TextInput & { subs: TextInput[] };

const inputClass =
  "w-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-base outline-none md:text-sm transition-[border-color,box-shadow] duration-150 hover:border-[var(--accent)]/60 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20";
const iconButton =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-transparent text-[var(--muted)] transition-[transform,background-color,color,border-color] duration-150 hover:border-[var(--border)] hover:bg-[var(--accent)]/8 hover:text-[var(--foreground)] active:scale-90 disabled:pointer-events-none disabled:opacity-30";

/**
 * 構成（中項目・小項目）の入力欄。中項目は1つずつカードにし、小項目はカードの中に字下げして並べる。
 * 並べ替えは @dnd-kit（つかむ部分をドラッグ。指・キーボードでも動く。ほかの項目は道をあけるように動く）。
 * 小項目は同じ中項目の中でだけ動かせる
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
  const sensors = useSensors(
    // 少し動かしてからドラッグを始める（入力欄を押しただけで動かないように）
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onSectionDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setSections((list) => arrayMove(list, list.findIndex((s) => s.id === active.id), list.findIndex((s) => s.id === over.id)));
  }

  const update = (id: number, patch: (s: SectionInput) => SectionInput) =>
    setSections((list) => list.map((s) => (s.id === id ? patch(s) : s)));

  return (
    <div className="flex flex-col gap-3">
      <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis, restrictToParentElement]} onDragEnd={onSectionDragEnd}>
        <SortableContext items={sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          <div className="flex flex-col gap-3">
            {sections.map((s, i) => (
              <SectionCard
                key={s.id}
                section={s}
                index={i}
                removable={sections.length > 1}
                sensors={sensors}
                onText={(text) => update(s.id, (x) => ({ ...x, text }))}
                onRemove={() => setSections((list) => list.filter((x) => x.id !== s.id))}
                onSubs={(subs) => update(s.id, (x) => ({ ...x, subs: typeof subs === "function" ? subs(x.subs) : subs }))}
                nextId={nextId}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <button
        type="button"
        onClick={() => setSections((list) => [...list, { id: nextId.current++, text: "", subs: [] }])}
        className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[var(--border-strong)] py-3 text-sm text-[var(--muted)] transition-[transform,background-color,border-color,color] duration-150 hover:border-[var(--accent)] hover:bg-[var(--accent)]/5 hover:text-[var(--accent)] active:scale-[0.99]"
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
  sensors,
  onText,
  onRemove,
  onSubs,
  nextId,
}: {
  section: SectionInput;
  index: number;
  removable: boolean;
  sensors: ReturnType<typeof useSensors>;
  onText: (text: string) => void;
  onRemove: () => void;
  onSubs: (subs: TextInput[] | ((prev: TextInput[]) => TextInput[])) => void;
  nextId: MutableRefObject<number>;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: section.id });
  // 小項目の欄を開いているか（中項目ごとにトグルで開閉する。最初は開いておく）
  const [open, setOpen] = useState(true);

  function onSubDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    onSubs((subs) => arrayMove(subs, subs.findIndex((x) => x.id === active.id), subs.findIndex((x) => x.id === over.id)));
  }

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`animate-in fade-in slide-in-from-top-1 flex flex-col rounded-xl border bg-[var(--surface)] p-3 duration-200 ${
        isDragging ? "relative z-10 border-[var(--accent)] shadow-lg" : "border-[var(--border)] shadow-[var(--shadow-card)]"
      }`}
    >
      <div className="flex items-center gap-2">
        {/* つかむ部分。ここをドラッグすると中項目ごと（小項目も一緒に）並べ替わる */}
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`中項目${index + 1}をドラッグして並べ替え`}
          className={`${iconButton} cursor-grab touch-none active:cursor-grabbing`}
        >
          <GripVertical size={18} aria-hidden />
        </button>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full num-center tabular-nums bg-[var(--accent)] text-xs font-bold text-[var(--accent-foreground)]">
          {index + 1}
        </span>
        {/* 中項目の入力欄は PC で半分の幅にする（横に長すぎたため。ユーザーの指示、2026-12-01） */}
        <div className="min-w-0 flex-1 md:max-w-[50%]">
          <input className={`${inputClass} font-medium`} value={section.text} onChange={(e) => onText(e.target.value)} placeholder="中項目を入力" />
        </div>
        {/* 小項目の欄を開閉するトグル。閉じているときは小項目の数を出す */}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={`中項目${index + 1}の小項目を${open ? "閉じる" : "開く"}`}
          className="flex h-8 shrink-0 items-center gap-1 rounded-md border border-[var(--border)] px-2 text-xs text-[var(--muted)] transition-[transform,background-color,border-color,color] duration-150 hover:border-[var(--accent)] hover:text-[var(--accent)] active:scale-95"
        >
          小項目 {section.subs.length}
          <ChevronDown size={16} aria-hidden className={`transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${open ? "" : "-rotate-90"}`} />
        </button>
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
      <div className="ml-[3.25rem] flex flex-col gap-2 border-l-2 border-[var(--accent)]/20 pl-3">
        <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis, restrictToParentElement]} onDragEnd={onSubDragEnd}>
          <SortableContext items={section.subs.map((x) => x.id)} strategy={verticalListSortingStrategy}>
            {section.subs.map((sub, j) => (
              <SubRow
                key={sub.id}
                sub={sub}
                label={`${index + 1}-${j + 1}`}
                onText={(text) => onSubs((subs) => subs.map((x) => (x.id === sub.id ? { ...x, text } : x)))}
                onRemove={() => onSubs((subs) => subs.filter((x) => x.id !== sub.id))}
              />
            ))}
          </SortableContext>
        </DndContext>
        <button
          type="button"
          onClick={() => onSubs((subs) => [...subs, { id: nextId.current++, text: "" }])}
          className="flex w-fit items-center gap-1 rounded-md border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--muted)] transition-[transform,background-color,border-color,color] duration-150 hover:border-[var(--accent)] hover:bg-[var(--accent)]/8 hover:text-[var(--accent)] active:scale-95"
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
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: sub.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`animate-in fade-in slide-in-from-top-1 flex items-center gap-2 rounded-lg duration-200 ${isDragging ? "relative z-10 bg-[var(--surface)] shadow-lg" : ""}`}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`小項目${label}をドラッグして並べ替え`}
        className={`${iconButton} h-7 w-7 cursor-grab touch-none active:cursor-grabbing`}
      >
        <GripVertical size={16} aria-hidden />
      </button>
      <span className="w-8 shrink-0 text-xs tabular-nums text-[var(--muted)]">{label}</span>
      <input className={inputClass} value={sub.text} onChange={(e) => onText(e.target.value)} placeholder="小項目を入力" />
      <button type="button" onClick={onRemove} aria-label={`小項目${label}を取り除く`} className={`${iconButton} h-7 w-7`}>
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
