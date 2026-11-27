"use client";

import { Select } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";

export type DropdownOption = { value: string; label: string };

// Radix の Select は空文字の値を持てないので、画面の中だけ別の値に置き換える
const EMPTY = "__empty__";
const toInner = (v: string) => (v === "" ? EMPTY : v);
const toOuter = (v: string) => (v === EMPTY ? "" : v);

/**
 * ブラウザ標準の<select>の代わりに使うドロップダウン。Radix の Select を使う
 * （キーボード操作・読み上げ・画面端での向きの調整に対応）。
 * name を渡すとフォーム送信用の隠し入力を置く（値は呼び出し側の value のまま）
 */
export function OriginalDropdown({
  name,
  value,
  onChange,
  options,
  placeholder = "選択してください",
  required = false,
}: {
  name?: string;
  value: string;
  onChange: (next: string) => void;
  options: DropdownOption[];
  placeholder?: string;
  required?: boolean;
}) {
  const hasValue = options.some((o) => o.value === value);
  return (
    <>
      {name && <input type="hidden" name={name} value={value} required={required} />}
      <Select.Root value={hasValue ? toInner(value) : undefined} onValueChange={(v) => onChange(toOuter(v))}>
        <Select.Trigger className="group flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left transition-[border-color,background-color,box-shadow] duration-150 ease-out outline-none hover:bg-[var(--accent)]/5 focus-visible:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]/20 active:scale-[0.99] data-[placeholder]:text-[var(--muted)]">
          <Select.Value placeholder={placeholder} />
          <Select.Icon asChild>
            <ChevronDown size={16} className="shrink-0 text-[var(--muted)] transition-transform duration-150 group-data-[state=open]:rotate-180" />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content
            position="popper"
            sideOffset={4}
            className="z-50 max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-lg data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2"
          >
            <Select.Viewport className="p-1">
              {options.map((opt) => (
                <Select.Item
                  key={opt.value}
                  value={toInner(opt.value)}
                  className="relative flex cursor-pointer items-center rounded-md py-2 pr-8 pl-3 text-sm outline-none select-none data-[highlighted]:bg-[var(--accent)]/8 data-[state=checked]:font-medium data-[state=checked]:text-[var(--accent)]"
                >
                  <Select.ItemText>{opt.label}</Select.ItemText>
                  <Select.ItemIndicator className="absolute right-2">
                    <Check size={16} />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </>
  );
}
