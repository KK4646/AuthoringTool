"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";

/**
 * その場で直せる文字。右の鉛筆ボタンを押すと、見た目を変えずにその文字のまま直せる（白い入力欄や確定ボタンは出さない）。
 * Enter か欄の外を押すと確定、Esc で取り消す。何も入れずに（または同じまま）Enter を押したら、変えずに終える。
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
  suffix,
  maxChars,
  href,
  startEditing = false,
  onEnd,
  placeholder,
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
  /** 直す文字のすぐ後ろに付ける、直さない文字（例: 全回数の「回」）。直している間もそのまま出す */
  suffix?: ReactNode;
  /** 直していないとき、この文字数を超えた分を「...」で省いて見せる（直している間は全部を出す） */
  maxChars?: number;
  /** 直していないとき、文字を押したら移るページ。カーソルを乗せると黒の下線と少しの浮きで、押せることを示す */
  href?: string;
  /** 最初から入力中の状態で始める（新しく足すときの行で使う） */
  startEditing?: boolean;
  /** 保存せずに終えたとき（Esc・空・同じまま）に呼ぶ */
  onEnd?: () => void;
  /** 空のときに薄く出す案内 */
  placeholder?: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(startEditing);
  const ref = useRef<HTMLSpanElement>(null);
  // Enter・Esc で終えた直後に届く「欄から離れた」を、もう一度の確定として扱わないための印
  const finished = useRef(false);
  const full = display ?? value;
  const shown = maxChars && [...full].length > maxChars ? `${[...full].slice(0, maxChars).join("")}...` : full;

  // 文字は React に描かせず、ここで直接入れる（直している間に React が書き換えると、入力中の文字が消えるため）
  useEffect(() => {
    if (!editing && ref.current) ref.current.textContent = shown;
  }, [shown, editing]);

  // 直し始めたら、文字の末尾にカーソルを置く（範囲選択はしない。続けてすぐ打てるように）
  useEffect(() => {
    const el = ref.current;
    if (!editing || !el) return;
    finished.current = false;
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
    if (finished.current) return;
    finished.current = true;
    const el = ref.current;
    const next = (el?.textContent ?? "").trim();
    setEditing(false);
    if (!el) return;
    if (!save || !next || next === value) {
      el.textContent = shown; // 変えずに終える
      onEnd?.();
      return;
    }
    // 確定した文字をすぐ見せ（保存が終わると新しい値で入れ直される）、保存に失敗したら元に戻す
    el.textContent = next.trimEnd();
    Promise.resolve(onSave(next)).then((ok) => {
      if (ok === false && ref.current) ref.current.textContent = shown;
    });
  }

  // 直している間は、タブの中身（main）の上に半透明の幕をかぶせて、ほかの要素を薄く見せる。直している欄だけ幕の上に出す。
  // 左の縦タブは main の外なので薄くしない。幕を押すと欄から離れるので確定になる（幕の下の別のボタンは押せない）
  const main = editing && typeof document !== "undefined" ? document.querySelector("main") : null;
  // 幕を main の大きさに合わせるため、直している間だけ main を位置の基準にする（終わったら元に戻す）
  useEffect(() => {
    if (!editing) return;
    const el = document.querySelector("main");
    if (!el) return;
    const before = el.style.position;
    if (!before) el.style.position = "relative";
    return () => {
      el.style.position = before;
    };
  }, [editing]);

  return (
    // 後ろに付ける文字（「回」など）があるときは、大きさの違う文字の下端をそろえる（items-baseline）
    <span className={`group inline-flex min-w-0 ${suffix ? "items-baseline" : "items-center"} gap-1.5 ${editing ? "relative z-50" : ""}`}>
      {main &&
        createPortal(
          <div aria-hidden className="animate-in fade-in absolute inset-0 z-40 bg-[var(--background)]/70 duration-150" />,
          main,
        )}
      <span
        ref={ref}
        role={editing ? "textbox" : href ? "link" : undefined}
        aria-label={label}
        data-placeholder={placeholder}
        contentEditable={editing}
        // ブラウザのスペルチェックの下線（打った文字ごとに出る）を出さない
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        suppressContentEditableWarning
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            finish(true);
          } else if (e.key === "Escape") {
            finish(false);
          }
        }}
        // ほかの所を押して欄から離れたときも、Enter と同じく確定する（ユーザーの指示、2026-11-28）。取り消しは Esc だけ
        onBlur={() => editing && finish(true)}
        // 文字をリンクにする（直していないときだけ）。キーボードでも Enter で移れる
        {...(href && !editing
          ? {
              tabIndex: 0,
              onClick: () => router.push(href),
              onKeyDownCapture: (e: React.KeyboardEvent) => e.key === "Enter" && router.push(href),
            }
          : {})}
        // 直している間は少し浮かせて、今ここを入力していると分かるようにする（下線は廃止。ユーザーの指示、2026-11-28）。
        // リンクにした文字は、カーソルを乗せると黒の下線（影で描く）と少しの浮きで押せることを示す
        className={`-mr-1 min-w-[1ch] shrink-0 whitespace-nowrap pr-1 outline-none empty:before:text-[var(--muted)] empty:before:content-[attr(data-placeholder)] transition-[transform,box-shadow] duration-150 ${
          editing
            ? "-translate-y-0.5"
            : href
              ? "cursor-pointer hover:-translate-y-0.5 hover:shadow-[0_2px_0_0_var(--foreground)]"
              : ""
        } ${className}`}
      />
      {/* 後ろに付ける文字も、直している間は同じだけ浮かせて、数字と下端をそろえたままにする */}
      {suffix && <span className={`transition-transform duration-150 ${editing ? "-translate-y-0.5" : ""}`}>{suffix}</span>}
      {editing ? (
        // 直している間は鉛筆を隠すが、同じ幅の空きを残す（右にそろえた文字がずれないように）
        (whileEditing ?? <span aria-hidden className="h-7 w-7 shrink-0 self-center" />)
      ) : (
        // 鉛筆は枠を付けず、カーソルを乗せたときだけ完全な丸の灰色の背景を出す（ユーザーの指示、2026-11-28。
        // 共通ルール「押せるものはボタンの見た目」の例外として my-apps/CLAUDE.md に書いた）
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label={`${label}を直す`}
          className="flex h-7 w-7 shrink-0 items-center justify-center self-center rounded-full text-[var(--muted)] transition-[transform,background-color,color] duration-150 hover:bg-gray-200 hover:text-[var(--foreground)] active:scale-90"
        >
          <Pencil size={14} aria-hidden />
        </button>
      )}
    </span>
  );
}
