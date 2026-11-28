"use client";

import { useRef, useState } from "react";
import { OutlineEditor, type SectionInput } from "@/components/OutlineEditor";

/** 開発用：見本の構成を入れた OutlineEditor。並べた順番を下に出す（並べ替えの確かめ用） */
export function OutlinePreview() {
  const nextId = useRef(100);
  const [sections, setSections] = useState<SectionInput[]>([
    { id: 1, text: "アクセス指定子とは", subs: [{ id: 11, text: "public" }, { id: 12, text: "private" }] },
    { id: 2, text: "使い分けの考え方", subs: [] },
    { id: 3, text: "よくある間違い", subs: [{ id: 31, text: "全部 public にする" }] },
  ]);
  return (
    <div className="flex flex-col gap-4">
      <OutlineEditor sections={sections} setSections={setSections} nextId={nextId} />
      <p id="order" className="text-xs text-[var(--muted)]">
        {sections.map((s) => `${s.text}[${s.subs.map((x) => x.text).join(",")}]`).join(" / ")}
      </p>
    </div>
  );
}
