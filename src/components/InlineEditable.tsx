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

  // 直し始めたら、文字の末尾にカーソルを置く（範囲選択はしない。続けてすぐ打てるように）
  useEffect(() => {
    const el = ref.current;
    if (!editing || !el) return;
    el.textContent = value;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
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
        // 直している間は、文字の下に下線を引き、少し浮かせて、今ここを入力していると分かるようにする
        // （下線は影で描いて、文字の位置や行の高さを変えない）
        className={`min-w-[1ch] break-words outline-none transition-[transform,box-shadow] duration-150 ${
          editing ? "-translate-y-0.5 shadow-[0_2px_0_0_var(--accent)]" : ""
        } ${className}`}
      />
      {editing ? (
        whileEditing
      ) : (
        // 鉛筆は枠を付けず、カーソルを乗せたときだけ完全な丸の灰色の背景を出す（ユーザーの指示、2026-11-28。
        // 共通ルール「押せるものはボタンの見た目」の例外として my-apps/CLAUDE.md に書いた）
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label={`${label}を直す`}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--muted)] transition-[transform,background-color,color] duration-150 hover:bg-gray-200 hover:text-[var(--foreground)] active:scale-90"
        >
          <Pencil size={14} aria-hidden />
        </button>
      )}
    </span>
  );
}
