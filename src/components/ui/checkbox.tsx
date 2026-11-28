"use client";

import { Checkbox as CheckboxPrimitive } from "radix-ui";
import { Check, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * 選ぶための四角（ブラウザ標準のチェックボックスは使わない決まりなので Radix で作る）。
 * checked に "indeterminate" を渡すと、一部だけ選んでいる印（横棒）を出す（全選択の四角で使う）
 */
export function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        "peer flex size-5 shrink-0 items-center justify-center rounded border-2 border-[var(--border-strong)] bg-[var(--surface)] transition-[background-color,border-color,transform] duration-150 outline-none hover:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30 active:scale-90 data-[state=checked]:border-[var(--accent)] data-[state=checked]:bg-[var(--accent)] data-[state=checked]:text-[var(--accent-foreground)] data-[state=indeterminate]:border-[var(--accent)] data-[state=indeterminate]:bg-[var(--accent)] data-[state=indeterminate]:text-[var(--accent-foreground)]",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center">
        {props.checked === "indeterminate" ? <Minus size={14} strokeWidth={3} /> : <Check size={14} strokeWidth={3} />}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
