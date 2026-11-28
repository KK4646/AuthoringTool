"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pencil } from "lucide-react";

/**
 * その場で直せる文字。右の鉛筆ボタンを押すと、見た目を変えずにその文字のまま直せる（白い入力欄や確定ボタンは出さない）。
 * Enter で確定、Esc か欄の外を押すと取り消す。何も入れずに（または同じまま）Enter を押したら、変えずに終える。
 * 日本語の変換を確定する Enter では確定しない。
 * whileEditing は直している間だけ横に出すもの（削除など、取り消せない操作を編集の奥に置くため）
 */
export function InlineEditable({
  value,
  display,
  onSave,
  label,
  className = "",
  whileEditing,
}: {
  value: string;
  /** 直していないときに見せる文字（無ければ value） */
  display?: string;
  /** 確定した文字を受け取る。同じ・空のときは呼ばない。false を返したら（保存の失敗）元の文字に戻す */
  onSave: (next: string) => void | boolean | Promise<boolean | void>;
  /** 読み上げ用の名前（例: 「クライアント名」） */
  label: string;
  className?: string;
  whileEditing?: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const shown = display ?? value;

  // 文字は React に描かせず、ここで直接入れる（直している間に React が書き換えると、入力中の文字が消えるため）
  useEffect(() => {
    if (!editing && ref.current) ref.current.textContent = shown;
  }, [shown, editing]);

  // 直し始めたら、文字の中にカーソルを入れて全体を選ぶ
  useEffect(() => {
    const el = ref.current;
    if (!editing || !el) return;
    el.textContent = value;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }, [editing, value]);

  function finish(save: boolean) {
    const el = ref.current;
    const next = (el?.textContent ?? "").trim();
    setEditing(false);
    if (!el) return;
    if (!save || !next || next === value) {
      el.textContent = shown; // 変えずに終える
      return;
    }
    // 確定した文字をすぐ見せ（保存が終わると新しい値で入れ直される）、保存に失敗したら元に戻す
    el.textContent = next.trimEnd();
    Promise.resolve(onSave(next)).then((ok) => {
      if (ok === false && ref.current) ref.current.textContent = shown;
    });
  }

  return (
    <span className="group inline-flex min-w-0 items-center gap-1.5">
      <span
        ref={ref}
        role={editing ? "textbox" : undefined}
        aria-label={label}
        contentEditable={editing}
        suppressContentEditableWarning
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            finish(true);
          } else if (e.key === "Escape") {
            finish(false);
          }
        }}
        onBlur={() => editing && finish(false)}
        className={`min-w-[1ch] break-words outline-none ${className}`}
      />
      {editing ? (
        whileEditing
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label={`${label}を直す`}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--muted)] transition-[transform,background-color,color,border-color] duration-150 hover:border-[var(--accent)] hover:bg-[var(--accent)]/8 hover:text-[var(--accent)] active:scale-90"
        >
          <Pencil size={14} aria-hidden />
        </button>
      )}
    </span>
  );
}
