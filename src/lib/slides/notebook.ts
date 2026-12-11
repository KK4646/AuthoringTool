import { blankCount } from "@/lib/slides/tasks";
import type { Deck } from "@/lib/slides/types";

// まとめ課題のノート（Jupyter ノートブック形式 .ipynb。Google Colab でも VS Code でも開ける）。
// 課題文 → 空欄つきのコード → 最後に開く答え（<details>）の順。課題が無い資料は null

type Cell = Record<string, unknown>;

// ノートのセルの中身は、1行ずつ改行つきの配列にする（nbformat の決まり）
const lines = (text: string): string[] => text.split("\n").map((l, i, all) => (i < all.length - 1 ? `${l}\n` : l));

const markdown = (text: string): Cell => ({ cell_type: "markdown", metadata: {}, source: lines(text) });
const code = (text: string): Cell => ({ cell_type: "code", metadata: {}, execution_count: null, outputs: [], source: lines(text) });

export function buildNotebook(deck: Deck): object | null {
  const tasks = deck.sections.flatMap((s) => (s.task ? [{ heading: s.heading, task: s.task }] : []));
  if (tasks.length === 0) return null;
  const cells: Cell[] = [
    markdown(`# ${deck.title}　まとめ課題\n\n空欄（\`____①____\` など）を埋めて、セルを実行しよう。最後の「答え」は、解いてから開く。`),
  ];
  tasks.forEach(({ heading, task }, i) => {
    cells.push(markdown(`## 課題${i + 1}　${heading}\n\n${task.prompt}\n\n空欄は ${blankCount(task.code)} か所。`));
    cells.push(code(task.code));
    cells.push(markdown(`<details>\n<summary>答え（解いてから開く）</summary>\n\n\`\`\`python\n${task.answer}\n\`\`\`\n\n</details>`));
  });
  return {
    cells,
    metadata: { kernelspec: { display_name: "Python 3", language: "python", name: "python3" }, language_info: { name: "python" } },
    nbformat: 4,
    nbformat_minor: 5,
  };
}
