"use client";

import { Toaster as Sonner } from "sonner";

/**
 * 画面の隅に出て自動で消える通知（sonner）の置き場所。layout に1つだけ置く。
 * 出すときは `import { toast } from "sonner"` → `toast.success("保存しました")` / `toast.error("…")`
 */
export function Toaster() {
  return (
    <Sonner
      position="top-center"
      richColors
      closeButton
      duration={3000}
      toastOptions={{
        className: "!rounded-xl !border !border-[var(--border)] !shadow-lg !font-[inherit]",
      }}
    />
  );
}
