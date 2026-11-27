type IconProps = { active: boolean; size?: number };

function Svg({ active, size = 22, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2 : 1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/** 作成タブ：スライド */
export function SlidesIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="4" width="18" height="12" rx="1.5" />
      <path d="M12 16v4M8 20h8M7 8h6M7 11h10" />
    </Svg>
  );
}

/** テンプレートタブ：重ねた紙 */
export function TemplateIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="7" y="3" width="13" height="15" rx="1.5" />
      <path d="M4 7v12.5A1.5 1.5 0 0 0 5.5 21H16" />
    </Svg>
  );
}

/** 授業タブ：学校の建物 */
export function SchoolIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 9.5 12 4l9 5.5" />
      <path d="M5 10v9h14v-9M10 19v-5h4v5" />
    </Svg>
  );
}

/** 履歴タブ：時計 */
export function HistoryIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </Svg>
  );
}

/** 編集タブ：鉛筆 */
export function EditIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
      <path d="M13.5 6.5l4 4" />
    </Svg>
  );
}

/** 開発用タブ：図解（箱と矢印） */
export function DiagramIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="4" width="7" height="6" rx="1" />
      <rect x="14" y="14" width="7" height="6" rx="1" />
      <path d="M10 7h4a3 3 0 0 1 3 3v4M17 14l-2-2M17 14l2-2" />
    </Svg>
  );
}

/** 開発用タブ：資料全体（重なったスライド） */
export function DeckIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="6" y="3" width="15" height="11" rx="1.5" />
      <path d="M3 8v10a1.5 1.5 0 0 0 1.5 1.5H17" />
      <path d="M10 8h7M10 11h4" />
    </Svg>
  );
}
