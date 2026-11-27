import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// クラス名をまとめ、Tailwind の重なったクラスは後のほうを残す（shadcn/ui の部品が使う）
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
