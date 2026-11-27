"use client";

import { Dialog } from "radix-ui";

/**
 * 画面中央のモーダル。中身（children）は呼び出し側で枠ごと描く。
 * Radix の Dialog を使う（Esc で閉じる・フォーカスを中に閉じ込める・背景のスクロールを止める）。
 * 表示している間だけ置く使い方（{open && <Modal …/>}）のままでよい
 */
export function Modal({
  onClose,
  children,
  title = "ダイアログ",
}: {
  onClose: () => void;
  children: React.ReactNode;
  /** 読み上げ用の見出し（画面には出さない） */
  title?: string;
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-x-hidden overflow-y-auto outline-none [scrollbar-width:none] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=open]:duration-200 [&::-webkit-scrollbar]:hidden"
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
