"use client";

import { AlertDialog } from "radix-ui";
import { buttonVariants } from "@/components/ui/button";

/**
 * ブラウザ標準のconfirm()の代わりに使う、画面中央の確認ダイアログ。
 * Radix の AlertDialog を使う（外側を押しても閉じない・Esc でキャンセル・フォーカスを中に閉じ込める）
 */
export function ConfirmDialog({
  message,
  confirmLabel = "削除する",
  onConfirm,
  onCancel,
}: {
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-3rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=open]:duration-200">
          <AlertDialog.Title className="sr-only">確認</AlertDialog.Title>
          <AlertDialog.Description className="mb-5 text-sm leading-relaxed text-[var(--foreground)]">{message}</AlertDialog.Description>
          <div className="flex justify-end gap-2">
            <AlertDialog.Cancel className={buttonVariants({ variant: "outline" })}>キャンセル</AlertDialog.Cancel>
            <AlertDialog.Action
              onClick={onConfirm}
              className={buttonVariants({ variant: "destructive" })}
            >
              {confirmLabel}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
